# Feature Inventory and Compatibility

Compatibility is directional: an engine’s ability to decode a format does not imply a safe or faithful conversion to every output. Inputs must be verified against the deployed engine build. `MVP` means recommended first release; `Later` needs separate validation; `Investigate` is not a launch promise.

## Recommended tool catalog

| Category        | Tool                                              | Inputs → outputs                                                        | Operation / realistic scope                                                       | Priority          | Processing                                      |
| --------------- | ------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------- | ----------------------------------------------- |
| Images          | Convert image                                     | JPEG, PNG, WebP, AVIF, TIFF → JPEG, PNG, WebP, AVIF, TIFF               | Raster conversion; alpha loss warning for JPEG                                    | MVP               | Browser for small files or Sharp worker         |
| Images          | Resize / crop / rotate                            | JPEG, PNG, WebP, AVIF, TIFF, SVG input → same raster outputs            | Dimensions, fit modes, crop coordinates, EXIF orientation                         | MVP               | Sharp worker; canvas optional for local preview |
| Images          | Compress                                          | JPEG, PNG, WebP, AVIF, TIFF → selected supported raster                 | Quality/effort controls; output size is not guaranteed smaller                    | MVP               | Sharp worker                                    |
| PDF             | Merge                                             | PDF → PDF                                                               | Preserve page objects where supported; reject encrypted/invalid inputs by default | MVP               | pdf-lib worker                                  |
| PDF             | Split / extract / reorder / delete / rotate pages | PDF → PDF                                                               | Page ranges validated; output is a new document                                   | MVP               | pdf-lib worker                                  |
| PDF             | Watermark / page numbers                          | PDF → PDF                                                               | Overlay text/image; warn that this is not redaction                               | MVP               | pdf-lib worker                                  |
| PDF             | PDF preview / extract text                        | PDF → rendered pages / plain text                                       | Preview via PDF.js; extraction fidelity varies                                    | MVP               | Browser PDF.js; backend only if needed          |
| PDF             | PDF → images                                      | PDF → PNG/JPEG per page                                                 | Resolution and page cap required                                                  | Later             | PDF.js browser or isolated renderer             |
| PDF             | Images → PDF                                      | JPEG/PNG → PDF                                                          | One image per page; page sizing and orientation                                   | Later             | pdf-lib worker                                  |
| Data            | JSON formatter / validate                         | JSON → JSON                                                             | Parse and pretty-print; no schema conversion                                      | MVP               | Browser, size capped                            |
| Data            | JSON ↔ YAML                                       | JSON/YAML → JSON/YAML                                                   | YAML features/tags restricted; reject unsafe custom tags                          | MVP               | Browser or API                                  |
| Data            | CSV ↔ TSV                                         | CSV/TSV → CSV/TSV                                                       | Explicit delimiter, quoting, encoding; no spreadsheet formula evaluation          | MVP               | Browser/API streaming                           |
| Documents       | DOC/DOCX ↔ PDF, ODT ↔ PDF                         | DOC, DOCX, ODT → PDF; PDF → DOCX is best-effort                         | Layout conversion depends on fonts and office features                            | Later             | Isolated LibreOffice worker                     |
| Documents       | TXT/Markdown/HTML ↔ PDF/DOCX/EPUB                 | TXT, Markdown, HTML, DOCX, EPUB → selected Pandoc outputs               | Structural conversions; styling may be lossy                                      | Later             | Pandoc sandbox, restricted readers/writers      |
| Spreadsheets    | XLS/XLSX/ODS/CSV → PDF/CSV/XLSX/ODS               | Listed input → listed output selectively                                | Formula, chart, macro and formatting compatibility varies                         | Later             | LibreOffice; macro execution disabled           |
| Presentations   | PPT/PPTX/ODP/PPSX → PDF                           | Listed presentation → PDF                                               | Rendering depends on fonts, transitions omitted                                   | Later             | LibreOffice                                     |
| Archives        | ZIP/TAR/GZ → ZIP/TAR/GZ                           | Extract/create allowlisted formats                                      | No RAR/7z/ISO in MVP; quotas, path and bomb defense required                      | Later             | Dedicated sandbox worker                        |
| XPS             | XPS → PDF/images                                  | XPS input                                                               | Requires renderer with verified license/support                                   | Investigate       | Separate processor decision                     |
| Image legacy    | GIF/BMP/SVG/HEIC/AVIF → selected raster           | HEIC depends on decoder and platform build; SVG is active-content input | Restricted SVG; animation behavior explicit                                       | Later             | Sharp/libvips plus optional codecs              |
| Protection      | Add password to PDF                               | PDF → encrypted PDF                                                     | Encryption strength/library support documented                                    | Investigate       | Dedicated PDF engine after validation           |
| Protection      | Remove PDF password                               | Authorized, password supplied → PDF                                     | Do not offer bypass/cracking; only open with supplied credential                  | Excluded from MVP | Engine/security review                          |
| File management | Rename / delete                                   | User-owned temporary object                                             | Rename metadata only; delete job objects and related records                      | MVP               | API/storage                                     |
| File management | Extract embedded images                           | PDF → images                                                            | May fail on unusual encodings/masks                                               | Later             | PDF engine, evaluate cases                      |

## Requested formats disposition

| Family        | Listed formats                                       | Launch stance                                                                                                  |
| ------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| PDF           | PDF, XPS                                             | PDF operations first; XPS unsupported until a licensed, reliable renderer is selected                          |
| Images        | JPG/JPEG, PNG, WebP, GIF, SVG, BMP, TIFF, AVIF, HEIC | MVP core JPEG/PNG/WebP/AVIF/TIFF; expand GIF/BMP/SVG with restrictions; HEIC requires codec/package validation |
| Documents     | DOC/DOCX, TXT, RTF, ODT, HTML, EPUB, Markdown        | DOCX/ODT/PDF via LibreOffice later; text/Markdown/HTML/EPUB subset via Pandoc later; RTF validate separately   |
| Spreadsheets  | XLS/XLSX, CSV, ODS, TSV                              | CSV/TSV MVP; office formats later through LibreOffice with fidelity caveats                                    |
| Presentations | PPT/PPTX, PPTM, ODP, PPSX                            | PDF output later; macros disabled; PPTM macros never executed                                                  |
| Archives      | ZIP, RAR, 7Z, TAR, GZ, ISO                           | ZIP/TAR/GZ later; RAR/7z require tool/license review; ISO is not generic archive conversion                    |
| Data          | JSON, XML, YAML, SQL                                 | JSON/YAML MVP, CSV/TSV; XML transforms later; SQL formatting only, never execute/import uploaded SQL           |

## Out of scope

Audio (MP3, WAV, AAC, M4A, FLAC, OGG, WMA) and video (MP4, MKV, AVI, MOV, WebM, WMV, MPEG) are out of scope. No audio/video tools, pages or FFmpeg workers are planned. Reintroducing them requires updating [PROJECT_FLOW.md](../../PROJECT_FLOW.md) and a separate cost, codec-licensing and security review.

## Excluded promises and conversion rules

- No universal “convert any file to any format” selector. Show only edges explicitly tested for that input, output, and engine build.
- PDF → DOCX is reconstructive and lossy; scanned PDF needs OCR, which is outside MVP. DOCX → PDF is usually more predictable but font/layout dependent.
- Office round trips can alter layout, formulas, charts, animations, or macros. LibreOffice compatibility is not identity with Microsoft Office.
- Archive “conversion” means repackaging only when the source can be safely listed/extracted and all entries pass quotas.
- Password protection is not DRM removal. Password removal only accepts a user-provided valid password; no cracking or bypass feature.
