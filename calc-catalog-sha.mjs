import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

function isDynamicRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function inlineLiteral(value) {
  if (Array.isArray(value)) return `[${value.map(inlineLiteral).join(", ")}]`;
  if (isDynamicRecord(value)) {
    const inner = Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}: ${inlineLiteral(v)}`);
    return `{ ${inner.join(", ")} }`;
  }
  return JSON.stringify(value) ?? "null";
}
function printLiteral(value, indent, prefixWidth = 0) {
  const flat = inlineLiteral(value);
  if (indent.length + prefixWidth + flat.length <= 120) return flat;
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const child = `${indent}  `;
    const commaWidth = (i) => (i < value.length - 1 ? 1 : 0);
    return `[\n${value.map((item, i) => `${child}${printLiteral(item, child, commaWidth(i))}`).join(",\n")}\n${indent}]`;
  }
  if (isDynamicRecord(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return "{}";
    const child = `${indent}  `;
    return `{\n${entries.map(([k, v]) => printLiteralField(k, v, child)).join(",\n")}\n${indent}}`;
  }
  return flat;
}
function printLiteralField(key, value, indent) {
  const name = JSON.stringify(key);
  const flat = inlineLiteral(value);
  const head = `${indent}${name}: ${flat}`;
  if (head.length + 1 <= 120) return head;
  if (typeof value === "string") return head;
  return `${indent}${name}: ${printLiteral(value, indent, name.length + 2)}`;
}
function sha256(v) {
  return createHash("sha256").update(v, "utf8").digest("hex");
}

const text = readFileSync(process.argv[2], "utf8");
const updatedAt = text.match(/updatedAt: "([^"]+)"/)[1];
const plugins = [];
const re = /\{\s*slug: "([^"]+)",\s*version: "([^"]+)",\s*featured: (true|false),\s*detailSha256: "([^"]+)",?\s*\}/g;
let m;
while ((m = re.exec(text))) plugins.push({ slug: m[1], version: m[2], featured: m[3] === "true", detailSha256: m[4] });
const literal = `${printLiteral({ updatedAt, plugins }, "")}\n`;
console.log(JSON.stringify({ count: plugins.length, sha: sha256(literal) }));
