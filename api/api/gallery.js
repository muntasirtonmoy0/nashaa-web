import * as ftp from "basic-ftp";
import formidable from "formidable";
import fs from "fs";
import path from "path";

export const config = {
  api: {
    bodyParser: false
  }
};

const VALID_SECTIONS = ["minecraft", "server", "meme", "promotion", "event"];
const IMAGE_EXTS = [".png", ".jpg", ".jpeg", ".gif", ".webp"];

async function connectFtp() {
  const client = new ftp.Client();
  client.ftp.verbose = false;
  await client.access({
    host: process.env.FTP_HOST || "ftp.snllc.info",
    user: process.env.FTP_USER || "nasha@snllc.info",
    password: process.env.FTP_PASS,
    secure: true,
    secureOptions: { rejectUnauthorized: false }
  });
  return client;
}

export default async function handler(req, res) {
  const publicBase = (process.env.FTP_PUBLIC_URL || "https://snllc.info").replace(/\/+$/, "");

  // GET: List all images across minecraft, server, meme, promotion, event folders
  if (req.method === "GET") {
    let client;
    try {
      client = await connectFtp();
      const items = [];

      for (const section of VALID_SECTIONS) {
        const remoteDir = `/gallery/${section}`;
        try {
          await client.ensureDir(remoteDir);
          const list = await client.list(remoteDir);
          for (const file of list) {
            if (!file.isFile) continue;
            const ext = path.extname(file.name).toLowerCase();
            if (!IMAGE_EXTS.includes(ext)) continue;

            const titlePart = file.name
              .replace(/^\d+-/, "")
              .replace(/\.[^.]+$/, "")
              .replace(/[-_]+/g, " ");

            items.push({
              id: `${section}-${file.name}`,
              section,
              title: titlePart || section.toUpperCase(),
              url: `${publicBase}/gallery/${section}/${encodeURIComponent(file.name)}`,
              uploadedAt: file.modifiedAt || new Date().toISOString()
            });
          }
        } catch (dirErr) {
          // Skip empty/missing folder
        }
      }

      items.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
      res.setHeader("Cache-Control", "no-store, max-age=0");
      return res.status(200).json({ items });
    } catch (err) {
      return res.status(500).json({ error: "FTP list failed: " + err.message });
    } finally {
      if (client) client.close();
    }
  }

  // POST: Upload image to /gallery/{section}/ on ftp.snllc.info
  if (req.method === "POST") {
    const form = formidable({ maxFileSize: 15 * 1024 * 1024 });

    form.parse(req, async (err, fields, files) => {
      if (err) {
        return res.status(400).json({ error: "Invalid file upload" });
      }

      const rawSection = Array.isArray(fields.section) ? fields.section[0] : fields.section;
      const section = String(rawSection || "server").toLowerCase().trim();
      if (!VALID_SECTIONS.includes(section)) {
        return res.status(400).json({ error: "Invalid gallery section" });
      }

      const rawTitle = Array.isArray(fields.title) ? fields.title[0] : fields.title;
      const uploaded = Array.isArray(files.image) ? files.image[0] : files.image;
      if (!uploaded || !uploaded.filepath) {
        return res.status(400).json({ error: "No image file provided" });
      }

      const ext = path.extname(uploaded.originalFilename || ".png").toLowerCase() || ".png";
      if (!IMAGE_EXTS.includes(ext)) {
        return res.status(400).json({ error: "Only PNG, JPG, GIF, and WEBP images are allowed" });
      }

      const safeSlug = String(rawTitle || "image")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || "image";
      const fileName = `${Date.now()}-${safeSlug}${ext}`;

      let client;
      try {
        client = await connectFtp();
        await client.ensureDir(`/gallery/${section}`);
        await client.uploadFrom(uploaded.filepath, `/gallery/${section}/${fileName}`);
        fs.unlink(uploaded.filepath, () => {});

        return res.status(200).json({
          ok: true,
          item: {
            id: `${section}-${fileName}`,
            section,
            title: rawTitle || safeSlug,
            url: `${publicBase}/gallery/${section}/${encodeURIComponent(fileName)}`,
            uploadedAt: new Date().toISOString()
          }
        });
      } catch (ftpErr) {
        return res.status(500).json({ error: "FTP upload failed: " + ftpErr.message });
      } finally {
        if (client) client.close();
      }
    });
    return;
  }

  return res.status(405).json({ error: "Method not allowed" });
}
