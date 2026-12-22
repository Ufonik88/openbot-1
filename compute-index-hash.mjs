import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const file = "apps/auth-api/src/lib/plugin-catalog.generated.ts";
const text = readFileSync(file, "utf8");

const startMarker = "export const PLUGIN_CATALOG_INDEX: PluginCatalogIndex = ";
const start = text.indexOf(startMarker);
if (start < 0) throw new Error("index start not found");
const objStart = start + startMarker.length;
const nextExport = text.indexOf("\nexport ", objStart);
if (nextExport < 0) throw new Error("next export not found");
let literal = text.slice(objStart, nextExport).trim();
if (literal.endsWith(";")) literal = literal.slice(0, -1);

const index = eval(`(${literal})`);

function sha256(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}
function isDynamicRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function inlineLiteral(value, mode) {
  if (Array.isArray(value)) return `[${value.map((item) => inlineLiteral(item, mode)).join(", ")}]`;
  if (isDynamicRecord(value)) {
    const pair = (key, item) => {
      const name = mode === "ts" ? key : JSON.stringify(key);
      return `${name}: ${inlineLiteral(item, mode)}`;
    };
    const inner = Object.entries(value).map(([key, item]) => pair(key, item));
    return `{ ${inner.join(", ")} }`;
  }
  if (typeof value === "string" && mode === "ts") return JSON.stringify(value);
  return JSON.stringify(value) ?? "null";
}
function printLiteral(value, indent, mode, prefixWidth = 0) {
  const flat = inlineLiteral(value, mode);
  if (indent.length + prefixWidth + flat.length <= 120) return flat;
  const closer = mode === "ts" ? ",\n" : "\n";
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const child = `${indent}  `;
    const commaWidth = (i) => (mode === "ts" || i < value.length - 1 ? 1 : 0);
    return `[\n${value.map((item, i) => `${child}${printLiteral(item, child, mode, commaWidth(i))}`).join(",\n")}${closer}${indent}]`;
  }
  if (isDynamicRecord(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return "{}";
    const child = `${indent}  `;
    return `{\n${entries.map(([key, item]) => printLiteralField(key, item, child, mode)).join(",\n")}${closer}${indent}}`;
  }
  return flat;
}
function printLiteralField(key, value, indent, mode) {
  const name = mode === "ts" ? key : JSON.stringify(key);
  const flat = inlineLiteral(value, mode);
  const head = `${indent}${name}: ${flat}`;
  if (head.length + 1 <= 120) return head;
  if (typeof value === "string" && mode === "ts" && name.length >= 5) return `${indent}${name}:\n${indent}  ${flat}`;
  if (typeof value === "string") return head;
  return `${indent}${name}: ${printLiteral(value, indent, mode, name.length + 2)}`;
}
function jsonLiteral(value) {
  return `${printLiteral(value, "", "json")}\n`;
}

const hash = sha256(jsonLiteral({ updatedAt: index.updatedAt, plugins: index.plugins }));
console.log("computed catalogSha256:", hash);
console.log("in index:", index.catalogSha256);

const snapshot = JSON.parse(readFileSync("resources/plugin-catalog/catalog.json", "utf8"));
const idxSlugs = index.plugins.map((p) => p.slug);
const snapSlugs = snapshot.plugins.map((p) => p.slug);
console.log("index plugins:", idxSlugs.length, "snapshot plugins:", snapSlugs.length);
const onlyIdx = idxSlugs.filter((s) => !snapSlugs.includes(s));
const onlySnap = snapSlugs.filter((s) => !idxSlugs.includes(s));
console.log("only in index:", onlyIdx);
console.log("only in snapshot:", onlySnap);
console.log("order equal:", JSON.stringify(idxSlugs) === JSON.stringify(snapSlugs));
