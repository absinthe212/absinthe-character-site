const { getSupabase, setJsonHeaders } = require("./_supabase");

module.exports = async function handler(req, res) {
  setJsonHeaders(res);

  if (req.method !== "GET") {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: "Method not allowed" }));
    return;
  }

  try {
    const supabase = getSupabase();
    const [media, comments, blockedWords] = await Promise.all([
      supabase.from("media_items").select("*").order("created_at", { ascending: false }),
      supabase.from("comments").select("*").order("created_at", { ascending: false }),
      supabase.from("blocked_words").select("word").order("word", { ascending: true }),
    ]);

    if (media.error) throw media.error;
    if (comments.error) throw comments.error;
    if (blockedWords.error) throw blockedWords.error;

    res.end(
      JSON.stringify({
        media: media.data || [],
        comments: comments.data || [],
        blockedWords: (blockedWords.data || []).map((item) => item.word),
      }),
    );
  } catch (error) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: error.message }));
  }
};
