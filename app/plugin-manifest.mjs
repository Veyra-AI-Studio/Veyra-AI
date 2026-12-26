// Browser port of Veyra-Plugins schema v1 (MIT). Source: https://github.com/Veyra-AI-Studio/Veyra-Plugins
// Only local validation and import adapters; no execution or network calls.

export const PERMISSIONS = Object.freeze(["read:public", "write:external", "network:external"]);
const SOURCES = new Set(["native", "mcp", "openapi"]);
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_BYTES = 128 * 1024;
const MAX_TOOLS = 32;

function fail(message) { throw new TypeError(message); }
function object(value, label) {
  if (value === null || typeof value !== "object" || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail(label + " must be an object");
  return value;
}
function boundedJson(value) {
  let count = 0;
  const seen = new Set();
  function walk(v, depth) {
    if (++count > 12000 || depth > 24) fail("Metadata is too complex");
    if (v === null || typeof v === "boolean" || typeof v === "string") return;
    if (typeof v === "number" && Number.isFinite(v)) return;
    if (typeof v !== "object") fail("Expected JSON-compatible data");
    if (seen.has(v)) fail("Metadata must not be cyclic");
    seen.add(v);
    if (!Array.isArray(v)) object(v, "Metadata");
    for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(v))) {
      if (Array.isArray(v) && key === "length") continue;
      if (BAD_KEYS.has(key)) fail("Unsafe metadata key: " + key);
      if (!("value" in descriptor) || !descriptor.enumerable) fail("Metadata must be plain JSON");
      walk(descriptor.value, depth + 1);
    }
    seen.delete(v);
  }
  walk(value, 0);
  const json = JSON.stringify(value);
  if (new TextEncoder().encode(json).length > MAX_BYTES) fail("Metadata exceeds 128 KiB");
  return JSON.parse(json);
}
function str(value, label, max, min = 1) {
  if (typeof value !== "string" || value.trim().length < min || value.length > max ||
      /[\u0000-\u001f\u007f]/u.test(value)) fail(label + " must be plain text (max " + max + ")");
  return value;
}
function onlyKeys(value, allowed, label) {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) fail("Unexpected " + label + " field: " + key);
}
function schema(value) {
  object(value, "inputSchema");
  if (value.type !== "object") fail("inputSchema.type must be object");
  function walk(v) {
    if (!v || typeof v !== "object") return;
    if (Array.isArray(v)) { v.forEach(walk); return; }
    for (const [key, child] of Object.entries(v)) {
      if (["$ref", "$dynamicRef", "$recursiveRef", "$id", "$schema"].includes(key))
        fail("Schema references and remote dialect identifiers are unsupported; use inline JSON Schema");
      if (["default", "examples", "example"].includes(key))
        fail("Remove defaults and examples before importing metadata");
      walk(child);
    }
  }
  walk(value);
  return value;
}
function secureHomepage(value) {
  str(value, "homepage", 2048);
  let url;
  try { url = new URL(value); } catch { fail("homepage must be an HTTPS URL"); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash)
    fail("homepage must use HTTPS without credentials, query, or fragment");
  return url.href;
}

/** Normalize and validate a local JSON manifest. No network requests or executable loading. */
export function validateManifest(input) {
  const m = object(boundedJson(input), "Manifest");
  onlyKeys(m, ["schemaVersion","id","name","description","version","source","homepage","permissions","tools"], "manifest");
  if (m.schemaVersion !== 1) fail("schemaVersion must be 1");
  if (typeof m.id !== "string" || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(m.id)) fail("id must be a lowercase slug");
  str(m.name, "name", 80);
  str(m.description, "description", 500);
  if (typeof m.version !== "string" || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[a-zA-Z0-9.-]+)?$/.test(m.version) || m.version.length > 64)
    fail("version must be major.minor.patch with optional prerelease");
  if (!SOURCES.has(m.source)) fail("source must be native, mcp or openapi");
  if (m.homepage !== undefined) m.homepage = secureHomepage(m.homepage);
  if (!Array.isArray(m.permissions) || m.permissions.some(p => !PERMISSIONS.includes(p)) ||
      new Set(m.permissions).size !== m.permissions.length) fail("Invalid or duplicate permissions");
  if (m.source !== "native" && !["network:external","write:external"].every(p => m.permissions.includes(p)))
    fail("Imported metadata requires network:external and write:external review");
  if (!Array.isArray(m.tools) || !m.tools.length || m.tools.length > MAX_TOOLS) fail("Provide 1–32 tools");
  const names = new Set();
  for (const tool of m.tools) {
    object(tool, "tool");
    onlyKeys(tool, ["name","description","inputSchema"], "tool");
    if (typeof tool.name !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/.test(tool.name))
      fail("Invalid tool name: use up to 64 ASCII letters, digits, _, . or -");
    if (names.has(tool.name)) fail("Duplicate tool name: " + tool.name);
    names.add(tool.name);
    str(tool.description, "tool description", 500);
    schema(tool.inputSchema);
  }
  m.permissions.sort();
  return m;
}
function importMetadata(meta, source, tools) {
  const m = object(boundedJson(meta), "Import metadata");
  onlyKeys(m, ["id","name","description","version","homepage"], "import");
  return validateManifest({schemaVersion:1, ...m, source, permissions:["network:external","write:external"], tools});
}

/** Convert a captured, complete MCP tools/list response or tools array (not a URL). */
export function importMcpTools(meta, source) {
  const input = boundedJson(source);
  const result = input?.result ?? input;
  const list = Array.isArray(result) ? result : result?.tools;
  if (!Array.isArray(list) || result?.nextCursor !== undefined) fail("Provide a complete tools/list response or tools array");
  if (!list.length || list.length > MAX_TOOLS) fail("Provide 1–32 MCP tools");
  return importMetadata(meta, "mcp", list.map(t => {
    object(t, "MCP tool");
    return {name:t.name, description:t.description ?? "Imported MCP tool; review before use", inputSchema:t.inputSchema};
  }));
}

/** Convert inline OpenAPI 3.0/3.1/3.2 JSON operation metadata. No endpoint or auth data retained. */
export function importOpenApi(meta, source) {
  const doc = object(boundedJson(source), "OpenAPI document");
  if (typeof doc.openapi !== "string" || !/^3\.[012]\.\d+$/.test(doc.openapi)) fail("Only OpenAPI 3.x JSON is supported");
  object(doc.paths, "paths");
  const tools = [];
  const methods = ["get","head","post","put","patch","delete","options","trace"];
  function inline(v, label) {
    object(v, label);
    if ("$ref" in v) fail("Resolve references offline before import: " + label);
    return v;
  }
  for (const [path, raw] of Object.entries(doc.paths)) {
    if (path.startsWith("x-")) continue;
    if (!path.startsWith("/")) fail("Invalid OpenAPI path");
    const item = inline(raw, "path item");
    for (const method of methods) {
      if (!Object.hasOwn(item, method)) continue;
      if (tools.length >= MAX_TOOLS) fail("Provide at most 32 OpenAPI operations");
      const operation = inline(item[method], "operation");
      if (!operation.operationId) fail("Every imported operation requires an operationId");
      const groups = new Map();
      for (const params of [item.parameters ?? [], operation.parameters ?? []]) {
        if (!Array.isArray(params)) fail("parameters must be an array");
        for (const param of params) {
          inline(param, "parameter");
          if (!["path","query","header","cookie"].includes(param.in)) fail("Unsupported parameter location");
          str(param.name, "parameter name", 100);
          if (param.in === "header" || param.in === "cookie") fail("Header and cookie parameters are unsupported; remove auth metadata");
          if (BAD_KEYS.has(param.name)) fail("Unsafe parameter name");
          const group = groups.get(param.in) ?? new Map();
          group.set(param.name, {schema:inline(param.schema, "parameter schema"), required:param.required === true || param.in === "path"});
          groups.set(param.in, group);
        }
      }
      const properties = {};
      const required = [];
      for (const [location, params] of groups) {
        const p = Object.fromEntries([...params].map(([name, value]) => [name, value.schema]));
        const r = [...params].filter(([,v]) => v.required).map(([name]) => name);
        properties[location] = {type:"object",properties:p,required:r,additionalProperties:false};
        if (r.length) required.push(location);
      }
      if (operation.requestBody !== undefined) {
        const body = inline(operation.requestBody, "requestBody");
        const json = body.content?.["application/json"];
        if (!json?.schema) fail("Only inline application/json request bodies are supported");
        properties.body = inline(json.schema, "request body schema");
        if (body.required === true) required.push("body");
      }
      tools.push({name:operation.operationId,description:operation.summary ?? operation.description ?? "Imported " + method.toUpperCase() + " operation",inputSchema:{type:"object",properties,required,additionalProperties:false}});
    }
  }
  return importMetadata(meta, "openapi", tools);
}

/** Convert provider-defined custom functions to portable Veyra v1 metadata.
 * Only function declarations are accepted, never full requests, built-ins, credentials or handlers.
 * Imported functions may have arbitrary side effects, so always require the external permissions.
 */
export function importProviderFunctions(meta, source, format) {
  const input = boundedJson(source);
  if (!['openai','anthropic','gemini'].includes(format)) fail('Unsupported provider format');
  let list = input;
  if (!Array.isArray(input)) {
    object(input, 'Provider declarations');
    onlyKeys(input, format === 'gemini' ? ['functionDeclarations','function_declarations','tools'] : ['tools'], 'provider wrapper');
    if (Object.keys(input).length !== 1) fail('Provide exactly one tool declaration list');
    list = input.tools ?? input.functionDeclarations ?? input.function_declarations;
  }
  if (format === 'gemini' && Array.isArray(list) && list.some(v=>v?.functionDeclarations || v?.function_declarations)) {
    list = list.flatMap(group=>{
      object(group,'Gemini tool group');
      onlyKeys(group,['functionDeclarations','function_declarations'],'Gemini tool group');
      const declarations = group.functionDeclarations ?? group.function_declarations;
      if (Object.keys(group).length !== 1 || !Array.isArray(declarations)) fail('Provide only Gemini function declarations');
      return declarations;
    });
  }
  if (!Array.isArray(list) || !list.length || list.length > MAX_TOOLS) fail('Provide 1–32 custom function definitions');
  function geminiSchema(s) {
    if (Array.isArray(s)) return s.map(geminiSchema);
    if (s === null || typeof s !== 'object') return s;
    return Object.fromEntries(Object.entries(s).map(([k,v]) => {
      if (k === 'type' && typeof v === 'string' && /^(OBJECT|ARRAY|STRING|INTEGER|NUMBER|BOOLEAN|NULL)$/.test(v)) return [k,v.toLowerCase()];
      // Property names are data, not schema keywords.
      if (['properties','patternProperties','$defs','definitions'].includes(k) && v && typeof v === 'object' && !Array.isArray(v))
        return [k,Object.fromEntries(Object.entries(v).map(([name,child])=>[name,geminiSchema(child)]))];
      if (['items','additionalItems','additionalProperties','contains','not','if','then','else','allOf','anyOf','oneOf','prefixItems','propertyNames','dependentSchemas'].includes(k)) {
        if (k === 'dependentSchemas' && v && typeof v==='object' && !Array.isArray(v)) return [k,Object.fromEntries(Object.entries(v).map(([name,child])=>[name,geminiSchema(child)]))];
        return [k,geminiSchema(v)];
      }
      return [k,v];
    }));
  }
  const tools=list.map(raw=>{
    object(raw,'Function declaration');
    let def=raw, params;
    if (format === 'openai') {
      if (raw.type !== 'function') fail('Only custom functions are supported; provider-hosted tools and plugins cannot be imported as executable tools');
      if (raw.function !== undefined) {
        onlyKeys(raw,['type','function'],'OpenAI tool');
        def=object(raw.function,'Function');
        onlyKeys(def,['name','description','parameters','strict'],'function');
      } else onlyKeys(raw,['type','name','description','parameters','strict'],'function');
      params=def.parameters;
    } else if (format === 'anthropic') {
      onlyKeys(raw,['name','description','input_schema','strict'],'Claude tool');
      params=raw.input_schema;
    } else {
      onlyKeys(raw,['name','description','parameters','parametersJsonSchema','parameters_json_schema','type'],'Gemini function');
      if (raw.type !== undefined && raw.type !== 'function') fail('Only custom functions are supported');
      const schemas=['parameters','parametersJsonSchema','parameters_json_schema'].filter(k=>Object.hasOwn(raw,k));
      if(schemas.length!==1)fail('Provide exactly one Gemini parameter schema');
      params=geminiSchema(raw[schemas[0]]);
    }
    if (def.strict !== undefined && typeof def.strict !== 'boolean') fail('strict must be boolean');
    return {name:def.name,description:def.description??'Imported custom function; review before use',inputSchema:params};
  });
  return importMetadata(meta,'native',tools);
}
