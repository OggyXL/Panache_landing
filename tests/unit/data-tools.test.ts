import { describe, expect, it } from "vitest"
import { csvToTsv } from "@/tools/csv-to-tsv/process"
import { findJsonError } from "@/tools/data/json-errors"
import { locate } from "@/tools/data/result"
import { runTextTool } from "@/tools/data/runner"
import { decodeText } from "@/tools/data/text"
import { formatJson } from "@/tools/json-formatter/process"
import { jsonToYaml } from "@/tools/json-to-yaml/process"
import { tsvToCsv } from "@/tools/tsv-to-csv/process"
import { yamlToJson } from "@/tools/yaml-to-json/process"

const ok = (result: ReturnType<typeof formatJson>) => {
  if (!result.ok) throw new Error(`Expected success, got: ${result.error.message}`)
  return result
}
const err = (result: ReturnType<typeof formatJson>) => {
  if (result.ok) throw new Error("Expected an error")
  return result.error
}

describe("JSON error positions", () => {
  it.each([
    ['{"a":}', 1, 6, /expected a value/i],
    ['{\n  "a": 1,\n  "b": tru\n}', 3, 8, /expected a value/i],
    ["[1, 2,]", 1, 7, /trailing comma/i],
    ["{'a': 1}", 1, 2, /double quotes/i],
    ['{"a": "line\nbreak"}', 1, 12, /line breaks/i],
    ['{"a": 1} x', 1, 10, /after the end/i],
    ['{"a" 1}', 1, 6, /":"/],
    ['{"a": "unclosed', 1, 7, /never closed/i],
  ])("%j → line %i, column %i", (input, line, column, message) => {
    const error = findJsonError(input)
    expect(error).toMatchObject({ line, column })
    expect(error.message).toMatch(message)
  })

  it("reports empty input without a position", () => {
    expect(findJsonError("   ")).toEqual({ message: "The input is empty." })
  })

  it("counts lines across Windows line endings", () => {
    expect(locate("a\r\nb\r\nc", 6)).toEqual({ line: 3, column: 1 })
  })
})

describe("formatJson", () => {
  it("pretty-prints, minifies and sorts keys", () => {
    const input = '{"b":1,"a":{"d":[1,2],"c":null}}'
    expect(ok(formatJson(input, { style: "2", sortKeys: false })).output).toBe(
      '{\n  "b": 1,\n  "a": {\n    "d": [\n      1,\n      2\n    ],\n    "c": null\n  }\n}',
    )
    expect(ok(formatJson(input, { style: "minify", sortKeys: true })).output).toBe(
      '{"a":{"c":null,"d":[1,2]},"b":1}',
    )
    expect(ok(formatJson('{"a":1}', { style: "tab", sortKeys: false })).output).toBe(
      '{\n\t"a": 1\n}',
    )
  })

  it("ignores a byte order mark", () => {
    expect(ok(formatJson('\uFEFF{"a":1}', { style: "minify", sortKeys: false })).output).toBe(
      '{"a":1}',
    )
  })

  it("returns a positioned error for invalid JSON", () => {
    expect(err(formatJson('{"a": tru}', { style: "2", sortKeys: false }))).toMatchObject({
      line: 1,
      column: 7,
    })
  })
})

describe("jsonToYaml", () => {
  it("converts and quotes strings YAML would misread", () => {
    const output = ok(
      jsonToYaml('{"name":"Ada","on":"yes","version":"1.0","none":"null","n":2}', {
        indent: "2",
        sortKeys: false,
      }),
    ).output
    expect(output).toContain("name: Ada")
    expect(output).toContain('"on": "yes"')
    expect(output).toContain('version: "1.0"')
    expect(output).toContain('none: "null"')
    expect(output).toContain('"n": 2')
  })

  it("never creates anchors for repeated values", () => {
    const output = ok(
      jsonToYaml('{"a":{"x":1},"b":{"x":1}}', { indent: "2", sortKeys: false }),
    ).output
    expect(output).not.toMatch(/[&*]/)
  })

  it("round-trips through yamlToJson", () => {
    const json = '{"list":[1,"two",true,null,{"deep":[]}],"text":"multi\\nline"}'
    const yaml = ok(jsonToYaml(json, { indent: "4", sortKeys: false })).output
    expect(JSON.parse(ok(yamlToJson(yaml, { style: "minify" })).output)).toEqual(JSON.parse(json))
  })
})

describe("yamlToJson", () => {
  it("converts plain YAML", () => {
    expect(ok(yamlToJson("a: 1\nb: [x, y]\nc: ~\n", { style: "minify" })).output).toBe(
      '{"a":1,"b":["x","y"],"c":null}',
    )
  })

  it("keeps dates and other non-JSON types as strings (core schema)", () => {
    expect(ok(yamlToJson("when: 2024-01-02\n", { style: "minify" })).output).toBe(
      '{"when":"2024-01-02"}',
    )
  })

  it("rejects custom tags instead of guessing", () => {
    const error = err(yamlToJson("a: !!python/object:os.system x\n", { style: "2" }))
    expect(error.message).toMatch(/custom yaml tags aren't supported/i)
    expect(err(yamlToJson("a: !custom x\n", { style: "2" })).message).toMatch(/custom/i)
  })

  it("stops alias bombs", () => {
    const bomb = [
      "a: &a [x, x, x, x, x, x, x, x, x, x]",
      "b: &b [*a, *a, *a, *a, *a, *a, *a, *a, *a, *a]",
      "c: &c [*b, *b, *b, *b, *b, *b, *b, *b, *b, *b]",
      "d: &d [*c, *c, *c, *c, *c, *c, *c, *c, *c, *c]",
      "e: [*d, *d, *d, *d, *d, *d, *d, *d, *d, *d]",
    ].join("\n")
    expect(err(yamlToJson(bomb, { style: "2" })).message).toMatch(/too many aliases/i)
  })

  it("rejects duplicate keys, multiple documents and broken syntax with a line", () => {
    expect(err(yamlToJson("a: 1\na: 2\n", { style: "2" })).message).toMatch(/unique|duplicate/i)
    expect(err(yamlToJson("a: 1\n---\nb: 2\n", { style: "2" })).message).toMatch(/2 YAML documents/)
    const broken = err(yamlToJson("a: [1, 2\nb: 3\n", { style: "2" }))
    expect(broken.line).toBeGreaterThan(0)
  })
})

describe("CSV and TSV", () => {
  it("converts CSV to TSV with quoted commas kept as text", () => {
    const result = ok(
      csvToTsv('name,city\n"Lovelace, Ada",London\n', { delimiter: "auto", escapeFormulae: false }),
    )
    expect(result.output).toBe("name\tcity\r\nLovelace, Ada\tLondon")
    expect(result.note).toBe("2 rows converted.")
  })

  it("detects semicolon-separated CSV", () => {
    expect(ok(csvToTsv("a;b\n1;2", { delimiter: "auto", escapeFormulae: false })).output).toBe(
      "a\tb\r\n1\t2",
    )
  })

  it("quotes fields that contain tabs, quotes or line breaks", () => {
    const output = ok(
      csvToTsv('a,b\n"has\ttab","line\nbreak"', { delimiter: ",", escapeFormulae: false }),
    ).output
    expect(output).toBe('a\tb\r\n"has\ttab"\t"line\nbreak"')
  })

  it("converts TSV to CSV, optionally quoting everything", () => {
    expect(
      ok(tsvToCsv("a\tb\n1\tx,y", { delimiter: ",", quoteAll: false, escapeFormulae: false }))
        .output,
    ).toBe('a,b\r\n1,"x,y"')
    expect(
      ok(tsvToCsv("a\tb", { delimiter: ";", quoteAll: true, escapeFormulae: false })).output,
    ).toBe('"a";"b"')
  })

  it("never evaluates formulas, and can neutralise them", () => {
    const input = "a\tb\n=1+1\t@SUM(A1)"
    expect(
      ok(tsvToCsv(input, { delimiter: ",", quoteAll: false, escapeFormulae: false })).output,
    ).toBe("a,b\r\n=1+1,@SUM(A1)")
    expect(
      ok(tsvToCsv(input, { delimiter: ",", quoteAll: false, escapeFormulae: true })).output,
    ).toBe('a,b\r\n"\'=1+1","\'@SUM(A1)"')
  })

  it("keeps leading zeros and long numbers as written", () => {
    expect(
      ok(csvToTsv("id,phone\n007,12345678901234567890", { delimiter: ",", escapeFormulae: false }))
        .output,
    ).toBe("id\tphone\r\n007\t12345678901234567890")
  })

  it("reports unclosed quotes and empty input", () => {
    expect(
      err(csvToTsv('a,b\n"open,1\n', { delimiter: ",", escapeFormulae: false })).message,
    ).toMatch(/closing quote/)
    expect(err(csvToTsv("  \n", { delimiter: "auto", escapeFormulae: false })).message).toBe(
      "The input is empty.",
    )
  })

  it("mentions ragged rows", () => {
    expect(ok(csvToTsv("a,b\n1\n", { delimiter: ",", escapeFormulae: false })).note).toMatch(
      /different numbers of columns/,
    )
  })
})

describe("runTextTool", () => {
  it("validates options and fills defaults", () => {
    expect(runTextTool("json-formatter", '{"a":1}', {})).toEqual({
      ok: true,
      output: '{\n  "a": 1\n}',
      note: "Valid JSON.",
    })
    expect(runTextTool("json-formatter", "{}", { style: "huge" })).toMatchObject({ ok: false })
    expect(runTextTool("nope", "{}", {})).toMatchObject({ ok: false })
  })
})

describe("decodeText", () => {
  it("reads UTF-8 and strips the BOM", () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]))).toEqual({
      text: "a",
      encoding: "utf-8",
    })
  })

  it("falls back to Windows-1252 for non-UTF-8 bytes", () => {
    expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toEqual({
      text: "café",
      encoding: "windows-1252",
    })
  })
})
