import { mkdir, readdir, copyFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const publicDir = fileURLToPath(new URL("../public/", import.meta.url));
async function copyDocs(source, dest) {
  await mkdir(dest, { recursive: true });
  const files = [];
  for (const entry of await readdir(source, { withFileTypes: true })) {
    if (entry.isDirectory())
      await copyDocs(
        path.join(source, entry.name),
        path.join(dest, entry.name),
      );
    else if (entry.name.endsWith(".md") && entry.name !== "index.md") {
      await copyFile(
        path.join(source, entry.name),
        path.join(dest, entry.name),
      );
      files.push(entry.name);
    }
  }
  if (files.length)
    await writeFile(
      path.join(dest, ".manifest.json"),
      JSON.stringify(files, null, 2),
    );
}
await copyDocs(path.join(root, "docs"), path.join(publicDir, "documentation"));
await copyFile(
  path.join(root, "CONTRIBUTING.md"),
  path.join(publicDir, "documentation/contributing.md"),
);
await copyFile(
  path.join(root, "LICENSING.md"),
  path.join(publicDir, "documentation/licensing.md"),
);
