import { createSupabaseServerClient } from "@/lib/supabase/server";

const fail = (message: string, status = 500) => Response.json({ error: message }, { status });
async function current() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { response: fail("Database connection is not configured.", 503) } as const;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: fail("Sign in required.", 401) } as const;
  return { supabase, user } as const;
}

export async function GET() {
  const access = await current();
  if ("response" in access) return access.response;
  const { data: rows, error } = await access.supabase.from("community_posts").select("id,author_id,caption,image_path,created_at,is_hidden").order("created_at", { ascending: false }).limit(100);
  if (error) return fail("Could not load community posts.");
  const posts = rows || [];
  const postIds = posts.map((post) => post.id);
  const authorIds = [...new Set(posts.map((post) => post.author_id))];
  const [commentsResult, likesResult, profilesResult] = await Promise.all([
    postIds.length ? access.supabase.from("post_comments").select("id,post_id,author_id,body,created_at").in("post_id", postIds).order("created_at", { ascending: true }) : Promise.resolve({ data: [], error: null }),
    postIds.length ? access.supabase.from("post_likes").select("post_id,user_id").in("post_id", postIds) : Promise.resolve({ data: [], error: null }),
    authorIds.length ? access.supabase.from("profiles").select("id,display_name").in("id", authorIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (commentsResult.error || likesResult.error || profilesResult.error) return fail("Could not load community details.");
  const names = new Map((profilesResult.data || []).map((profile) => [profile.id, profile.display_name]));
  const commentsByPost = new Map<string, Array<{ id: string; authorId: string; author: string; text: string; createdAt: string }>>();
  for (const comment of commentsResult.data || []) {
    const list = commentsByPost.get(comment.post_id) || [];
    list.push({ id: comment.id, authorId: comment.author_id, author: names.get(comment.author_id) || "HealthFlow member", text: comment.body, createdAt: comment.created_at });
    commentsByPost.set(comment.post_id, list);
  }
  const likesByPost = new Map<string, string[]>();
  for (const like of likesResult.data || []) likesByPost.set(like.post_id, [...(likesByPost.get(like.post_id) || []), like.user_id]);
  return Response.json({ userId: access.user.id, posts: posts.map((post) => ({ id: post.id, authorId: post.author_id, author: names.get(post.author_id) || "HealthFlow member", caption: post.caption, image: post.image_path || undefined, createdAt: post.created_at, likes: likesByPost.get(post.id) || [], comments: commentsByPost.get(post.id) || [] })) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const access = await current();
  if ("response" in access) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return fail("Invalid JSON.", 400); }
  const action = body.action;
  if (action === "post") {
    const caption = typeof body.caption === "string" ? body.caption.trim() : "";
    const image = typeof body.image === "string" ? body.image : "";
    if (caption.length > 2000 || image.length > 600000 || !image.startsWith("data:image/")) return fail("Post details are invalid.", 400);
    const { data, error } = await access.supabase.from("community_posts").insert({ author_id: access.user.id, caption, image_path: image }).select("id,author_id,caption,image_path,created_at").single();
    if (error) return fail("Could not publish post.");
    return Response.json({ post: { id: data.id, authorId: data.author_id, author: "", caption: data.caption, image: data.image_path, createdAt: data.created_at, likes: [], comments: [] } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  }
  const postId = typeof body.post_id === "string" ? body.post_id : "";
  if (!/^[0-9a-f-]{36}$/i.test(postId)) return fail("Post was not found.", 400);
  if (action === "comment") {
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text || text.length > 1000) return fail("Comment must contain 1–1000 characters.", 400);
    const { data, error } = await access.supabase.from("post_comments").insert({ post_id: postId, author_id: access.user.id, body: text }).select("id,post_id,author_id,body,created_at").single();
    if (error) return fail("Could not save comment.");
    const { data: profile } = await access.supabase.from("profiles").select("display_name").eq("id", access.user.id).maybeSingle();
    return Response.json({ comment: { id: data.id, postId: data.post_id, authorId: data.author_id, author: profile?.display_name || "HealthFlow member", text: data.body, createdAt: data.created_at } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  }
  if (action === "like") {
    if (body.enabled === true) {
      const { error } = await access.supabase.from("post_likes").upsert({ post_id: postId, user_id: access.user.id }, { onConflict: "post_id,user_id" });
      if (error) return fail("Could not like post.");
    } else {
      const { error } = await access.supabase.from("post_likes").delete().eq("post_id", postId).eq("user_id", access.user.id);
      if (error) return fail("Could not remove like.");
    }
    return Response.json({ saved: true }, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (action === "report") {
    const allowed = ["spam", "harassment", "misinformation", "inappropriate", "other"];
    if (!allowed.includes(String(body.reason)) || typeof body.details !== "string" || body.details.length > 1000) return fail("Report details are invalid.", 400);
    const { error } = await access.supabase.from("post_reports").insert({ post_id: postId, reporter_id: access.user.id, reason: body.reason, details: body.details.trim() });
    if (error) return fail("Could not send report.");
    return Response.json({ sent: true }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  }
  return fail("Community action is invalid.", 400);
}

export async function DELETE(request: Request) {
  const access = await current();
  if ("response" in access) return access.response;
  const postId = new URL(request.url).searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(postId)) return fail("Post was not found.", 400);
  const { data: profile } = await access.supabase.from("profiles").select("role").eq("id", access.user.id).maybeSingle();
  let query = access.supabase.from("community_posts").delete().eq("id", postId);
  if (profile?.role !== "admin") query = query.eq("author_id", access.user.id);
  const { data, error } = await query.select("id").maybeSingle();
  if (error) return fail("Could not remove post.");
  if (!data) return fail("Post was not found or cannot be removed.", 404);
  return Response.json({ deleted: true }, { headers: { "Cache-Control": "private, no-store" } });
}
