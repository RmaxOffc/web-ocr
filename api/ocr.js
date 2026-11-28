const MODEL = "gemini-2.5-flash";

module.exports.config = { api: { bodyParser: { sizeLimit: "12mb" } } };
module.exports = async (req, res) => {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "GEMINI_API_KEY belum disetel di Vercel Environment Variables." });
  try {
    const { image, mimeType } = req.body || {};
    if (typeof image !== "string" || !image) return res.status(400).json({ error: "Gambar tidak ditemukan." });
    if (image.length > 12000000) return res.status(413).json({ error: "Gambar terlalu besar. Maksimal sekitar 8 MB." });
    const mime = ["image/jpeg","image/png","image/webp"].includes(mimeType) ? mimeType : "image/jpeg";
    const prompt = [
      "Transcribe this mobile game scoreboard screenshot into JSON. Read two teams and up to four visible player rows per team, in top-to-bottom order.",
      "NICKNAMES ARE THE HIGHEST PRIORITY: copy every nickname exactly, preserving Unicode, decorative glyphs, vertical strokes, symbols, brackets, punctuation, spaces and capitalization. Do not transliterate or strip symbols. Do not mistake glyphs for separators. If genuinely unreadable, return empty nickname and explain in note. Never invent a name.",
      "Read columns separately: rating, goals, assists, passes, defense. Rating must be 0.1 through 10.0 with one decimal. Other stats are non-negative integers. If uncertain, return empty string rather than guessing.",
      "Read match score if visible. Do not fabricate rows or values. Output JSON only."
    ].join("\n");
    const schema = { type:"OBJECT", properties:{ score:{type:"STRING"}, teamA:{type:"OBJECT",properties:{name:{type:"STRING"},players:{type:"ARRAY",items:{type:"OBJECT",properties:{nickname:{type:"STRING"},rating:{type:"STRING"},goals:{type:"STRING"},assists:{type:"STRING"},passes:{type:"STRING"},defense:{type:"STRING"},note:{type:"STRING"}},required:["nickname","rating","goals","assists","passes","defense","note"]}}},required:["name","players"]}, teamB:{type:"OBJECT",properties:{name:{type:"STRING"},players:{type:"ARRAY",items:{type:"OBJECT",properties:{nickname:{type:"STRING"},rating:{type:"STRING"},goals:{type:"STRING"},assists:{type:"STRING"},passes:{type:"STRING"},defense:{type:"STRING"},note:{type:"STRING"}},required:["nickname","rating","goals","assists","passes","defense","note"]}}},required:["name","players"]}, notes:{type:"ARRAY",items:{type:"STRING"}}},required:["score","teamA","teamB","notes"] };
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent?key=" + encodeURIComponent(key), { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt},{inline_data:{mime_type:mime,data:image}}]}],generationConfig:{temperature:0,responseMimeType:"application/json",responseSchema:schema}}) });
    const payload = await response.json();
    if (!response.ok) return res.status(response.status >= 500 ? 502 : response.status).json({error:payload?.error?.message || "Gemini API request failed."});
    const raw = payload?.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("") || "";
    if (!raw) return res.status(502).json({error:"Model tidak mengembalikan hasil OCR."});
    const parsed = JSON.parse(raw);
    const team = t => ({name:String(t?.name||""),players:Array.from({length:4},(_,i)=>{const p=t?.players?.[i]||{};const r=String(p.rating||"").replace(",",".");const n=Number(r);return {nickname:String(p.nickname||"").slice(0,80),rating:r&&Number.isFinite(n)&&n>=.1&&n<=10?n.toFixed(1):"",goals:/^\d{1,2}$/.test(String(p.goals||""))?String(p.goals):"",assists:/^\d{1,2}$/.test(String(p.assists||""))?String(p.assists):"",passes:/^\d{1,2}$/.test(String(p.passes||""))?String(p.passes):"",defense:/^\d{1,2}$/.test(String(p.defense||""))?String(p.defense):"",note:String(p.note||"")}})});
    return res.status(200).json({score:String(parsed.score||""),teamA:team(parsed.teamA),teamB:team(parsed.teamB),notes:Array.isArray(parsed.notes)?parsed.notes.map(String):[]});
  } catch(e) { console.error("OCR error",e); return res.status(500).json({error:"OCR gagal memproses gambar. Coba screenshot lebih jelas."}); }
}