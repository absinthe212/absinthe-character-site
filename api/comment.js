const { getSupabase, parseBody, setJsonHeaders } = require("./_supabase");

module.exports = async function handler(req, res) {
  setJsonHeaders(res);

  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: "Method not allowed" }));
    return;
  }

  try {
    const body = await parseBody(req);
    const name = String(body.name || "").trim().slice(0, 20);
    const text = String(body.text || "").trim().slice(0, 180);

    if (!name || !text) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: "昵称和留言不能为空。" }));
      return;
    }

    const supabase = getSupabase();
    const { data: words, error: wordsError } = await supabase.from("blocked_words").select("word");
    if (wordsError) throw wordsError;

    const content = `${name} ${text}`.toLowerCase();
    const blocked = (words || []).find((item) => content.includes(item.word.toLowerCase()));
    if (blocked) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: "留言包含屏蔽词，不能发布。" }));
      return;
    }

    const { data, error } = await supabase
      .from("comments")
      .insert({ name, text })
      .select("*")
      .single();
    if (error) throw error;

    res.end(JSON.stringify({ comment: data }));
  } catch (error) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: error.message }));
  }
};
