# Frontend Pages and Components

## Public and application pages

| Route family                              | Rendering                                | Purpose                                                                  |
| ----------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------ |
| `/`                                       | Server rendered                          | Value proposition, popular tools, categories, trust/privacy summary      |
| `/tools`                                  | Server rendered                          | Searchable tool directory with actual available tools                    |
| `/tools/{category}`                       | Server rendered                          | Category overview and curated tools                                      |
| `/tools/{tool-slug}`                      | Server rendered shell + client workspace | Unique instructions, supported formats, FAQs, upload and operation UI    |
| `/pricing`                                | Server rendered                          | Free limits and later paid plan details                                  |
| `/blog/{slug}`                            | Server rendered                          | Reviewed educational content                                             |
| `/help`, `/help/{slug}`                   | Server rendered                          | User support and troubleshooting                                         |
| `/login`, `/register`, `/forgot-password` | Client forms + server actions/API        | Optional account lifecycle                                               |
| `/dashboard`, `/history`, `/settings`     | Authenticated                            | Usage, metadata history, preferences                                     |
| `/privacy`, `/terms`, `/security`         | Server rendered                          | Policies and service behavior                                            |
| `/admin`                                  | Restricted                               | Tool flags, limits, job health, audit logs; no content access by default |

## Component map

```text
AppShell
├── SiteHeader / PrimaryNav / Search
├── Breadcrumbs
├── ToolIntro (server) / SupportedFormats / Instructions / FAQ
├── ToolWorkspace (client)
│   ├── Dropzone / FilePicker / FileQueue
│   ├── FormatSelector / ToolOptions (schema-driven)
│   ├── ValidationSummary / PrivacyNotice
│   ├── JobProgress / CancelAction / ErrorSummary
│   └── ResultCard / DownloadButton / DeleteAction
├── RelatedTools / EducationalContent
└── SiteFooter
```

Use reusable primitives for controls, but keep each tool's options in a typed schema and avoid one component with hidden format-specific branches. React Hook Form + Zod is appropriate for complex option forms; simple image options can use controlled inputs. shadcn/ui components are source code and should be adapted to accessible product patterns. Keep tool copy as authored structured content, not auto-generated boilerplate.

## UX and accessibility

- Show selected file names, detected type, size, limits, and removal control before upload.
- Explain why a file is rejected and what accepted inputs are supported.
- Provide visible upload, validation, queue, processing and failure states. Announce asynchronous changes with a polite live region.
- Preserve option state during recoverable failures; never auto-submit a new conversion unexpectedly.
- Give destructive delete/cancel actions clear labels; avoid modal dependence for basic workflows.
- Test keyboard-only use, screen readers, 200% zoom, reduced motion, contrast and mobile touch targets.
- Error copy should identify whether retry is safe and whether the input remains available.
