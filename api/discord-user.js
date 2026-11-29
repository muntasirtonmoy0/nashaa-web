// api/discord-user.js — Vercel Serverless Function (fetches live Discord PFP, Avatar Decoration & Username without any bot in the server)
export default async function handler(req, res) {
  const { id } = req.query;
  if (!id || !/^\d{17,20}$/.test(String(id))) {
    return res.status(400).json({ error: "Invalid Discord Snowflake ID" });
  }

  const token = process.env.DISCORD_LOOKUP_TOKEN;

  try {
    let user = null;

    if (token) {
      const r = await fetch(`https://discord.com/api/v10/users/${id}`, {
        headers: { Authorization: `Bot ${token}` },
        cache: "no-store"
      });
      if (r.ok) user = await r.json();
    }

    // Fallback public lookup if DISCORD_LOOKUP_TOKEN is not set in Vercel Environment Variables
    if (!user) {
      const fallback = await fetch(`https://japi.rest/discord/v1/user/${id}`, {
        cache: "no-store"
      });
      if (fallback.ok) {
        const json = await fallback.json();
        user = json.data || json;
      }
    }

    if (!user || !user.id) {
      return res.status(404).json({ error: "Discord user not found" });
    }

    const avatarHash = user.avatar;
    const avatarExt = avatarHash && avatarHash.startsWith("a_") ? "gif" : "png";
    const avatarUrl = avatarHash
      ? `https://cdn.discordapp.com/avatars/${user.id}/${avatarHash}.${avatarExt}?size=256&passthrough=true`
      : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(user.id) >> 22n) % 6n)}.png`;

    const decoAsset =
      (user.avatar_decoration_data && user.avatar_decoration_data.asset) ||
      (typeof user.avatar_decoration === "string" ? user.avatar_decoration : null);

    const decorationUrl = decoAsset
      ? `https://cdn.discordapp.com/avatar-decoration-presets/${decoAsset}.png?size=256&passthrough=true`
      : null;

    res.setHeader("Cache-Control", "no-store, max-age=0");
    return res.status(200).json({
      id: user.id,
      username: user.username,
      globalName: user.global_name || user.username,
      avatarUrl,
      decorationUrl
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch Discord profile" });
  }
}
