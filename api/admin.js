const {
  bucket,
  cleanFileName,
  extensionFromName,
  getSupabase,
  parseBody,
  requirePassword,
  setJsonHeaders,
} = require("./_supabase");
const crypto = require("node:crypto");

function mediaFolder(kind) {
  if (kind === "song") return "songs";
  if (kind === "video") return "videos";
  return "images";
}

module.exports = async function handler(req, res) {
  setJsonHeaders(res);

  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: "Method not allowed" }));
    return;
  }

  try {
    const body = await parseBody(req);
    if (!requirePassword(body.password)) {
      res.statusCode = 401;
      res.end(JSON.stringify({ error: "管理密码不正确。" }));
      return;
    }

    const supabase = getSupabase();

    if (body.action === "createUpload") {
      const kind = ["image", "song", "video"].includes(body.kind) ? body.kind : "image";
      const fileName = cleanFileName(body.fileName);
      const ext = extensionFromName(fileName);
      const path = `${mediaFolder(kind)}/${Date.now()}-${crypto.randomUUID()}${ext}`;
      const { data, error } = await supabase.storage.from(bucket).createSignedUploadUrl(path);
      if (error) throw error;

      res.end(
        JSON.stringify({
          upload: data,
          bucket,
          supabaseUrl: process.env.SUPABASE_URL,
          supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
          path,
          kind,
          fileName,
        }),
      );
      return;
    }

    if (body.action === "finalizeUpload") {
      const kind = ["image", "song", "video"].includes(body.kind) ? body.kind : "image";
      const fileName = cleanFileName(body.fileName);
      const title = String(body.title || fileName.replace(/\.[^.]+$/, "") || "未命名").slice(0, 80);
      const path = String(body.path || "");
      const mime = String(body.mime || "application/octet-stream");
      const publicUrl = supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;

      const { data, error } = await supabase
        .from("media_items")
        .insert({ kind, title, file_name: fileName, mime, path, url: publicUrl })
        .select("*")
        .single();
      if (error) throw error;

      res.end(JSON.stringify({ media: data }));
      return;
    }

    if (body.action === "deleteMedia") {
      const { data: item, error: findError } = await supabase
        .from("media_items")
        .select("*")
        .eq("id", body.id)
        .single();
      if (findError) throw findError;

      await supabase.storage.from(bucket).remove([item.path]);
      const { error } = await supabase.from("media_items").delete().eq("id", body.id);
      if (error) throw error;

      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (body.action === "clearMedia") {
      const { data: items, error: listError } = await supabase.from("media_items").select("path");
      if (listError) throw listError;
      const paths = (items || []).map((item) => item.path);
      if (paths.length) await supabase.storage.from(bucket).remove(paths);
      const { error } = await supabase.from("media_items").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      if (error) throw error;
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (body.action === "deleteComment") {
      const { error } = await supabase.from("comments").delete().eq("id", body.id);
      if (error) throw error;
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (body.action === "clearComments") {
      const { error } = await supabase.from("comments").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      if (error) throw error;
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (body.action === "saveBlockedWords") {
      const words = Array.from(new Set((body.words || []).map((word) => String(word).trim()).filter(Boolean)));
      await supabase.from("blocked_words").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      if (words.length) {
        const { error } = await supabase.from("blocked_words").insert(words.map((word) => ({ word })));
        if (error) throw error;
      }
      res.end(JSON.stringify({ ok: true, words }));
      return;
    }

    if (body.action === "exportData") {
      const [media, comments, blockedWords] = await Promise.all([
        supabase.from("media_items").select("*").order("created_at", { ascending: false }),
        supabase.from("comments").select("*").order("created_at", { ascending: false }),
        supabase.from("blocked_words").select("word").order("word", { ascending: true }),
      ]);
      if (media.error) throw media.error;
      if (comments.error) throw comments.error;
      if (blockedWords.error) throw blockedWords.error;
      res.end(JSON.stringify({ media: media.data, comments: comments.data, blockedWords: blockedWords.data }));
      return;
    }

    res.statusCode = 400;
    res.end(JSON.stringify({ error: "Unknown action" }));
  } catch (error) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: error.message }));
  }
};
