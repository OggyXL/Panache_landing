import type { Metadata } from "next"
import Link from "next/link"
import ScrollReveal from "./scroll-reveal"
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  FileArchive,
  FileImage,
  FileText,
  LockKeyhole,
  Scissors,
  Sparkles,
  WandSparkles,
  type LucideIcon,
} from "lucide-react"
import { JsonLd } from "@/components/seo/JsonLd"
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from "@/config/site"
import { organizationJsonLd, websiteJsonLd } from "@/lib/seo/json-ld"
import { buildMetadata } from "@/lib/seo/metadata"
import { CATEGORY_ICONS } from "@/tools/category-icons"
import { categoryPath, getCategoryById } from "@/tools/categories"
import { CATEGORIES, getToolById, isLive, liveToolCount, toolPath } from "@/tools/registry"

export const metadata: Metadata = buildMetadata({
  title: `${SITE_NAME}: ${SITE_TAGLINE}`,
  description: SITE_DESCRIPTION,
  path: "/",
  absoluteTitle: true,
})

const categories = CATEGORIES.map((category) => {
  const live = liveToolCount(category.id)
  return {
    ...category,
    href: categoryPath(category),
    icon: CATEGORY_ICONS[category.id],
    count: live > 0 ? `${live} ${live === 1 ? "tool" : "tools"}` : "Coming soon",
  }
})

// Homepage favourites, by registry id. A tool links to its own page once it is live,
// and to its category page until then.
const QUICK_TOOLS: { id: string; icon: LucideIcon; tint: string }[] = [
  { id: "merge-pdf", icon: FileText, tint: "lavender" },
  { id: "split-pdf", icon: Scissors, tint: "mint" },
  { id: "images-to-pdf", icon: FileImage, tint: "peach" },
  { id: "resize-image", icon: WandSparkles, tint: "blue" },
]

const quickTools = QUICK_TOOLS.map(({ id, icon, tint }) => {
  const tool = getToolById(id)
  if (!tool) throw new Error(`Homepage quick tool "${id}" is not in the registry`)
  return {
    title: tool.name,
    detail: tool.tagline,
    icon,
    tint,
    href: isLive(tool) ? toolPath(tool) : categoryPath(getCategoryById(tool.category)),
  }
})

export default function Page() {
  return (
    <main id="main-content">
      <ScrollReveal />
      <JsonLd data={websiteJsonLd()} />
      <JsonLd data={organizationJsonLd()} />

      <section className="hero" id="top">
        <div className="hero-copy" data-reveal>
          <div className="eyebrow">
            <Sparkles size={15} /> FILE TASKS, MADE SIMPLE
          </div>
          <h1>
            Make every file
            <br />
            work <span>for you.</span>
          </h1>
          <p className="hero-description">
            The little file jobs shouldn’t take up your whole day. Convert, organize, and get on
            with it.
          </p>
          <div className="hero-actions">
            <Link href="#tools" className="button-primary">
              Find your tool <ArrowRight size={17} />
            </Link>
            <div className="hero-note">
              <LockKeyhole size={15} /> Private by design
            </div>
          </div>
          <div className="hero-proof">
            <div className="proof-avatars" aria-hidden="true">
              <span>J</span>
              <span>M</span>
              <span>A</span>
              <span>
                <Sparkles size={13} />
              </span>
            </div>
            <p>
              <strong>A calmer way to work with files.</strong>
              <br />
              Useful tools, without the busywork.
            </p>
          </div>
        </div>

        <div
          className="hero-art"
          aria-label="Illustration of a file conversion workspace"
          data-reveal
        >
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />
          <div className="float-chip chip-top">
            <span className="chip-sparkle">
              <Sparkles size={15} />
            </span>{" "}
            Ready when you are
          </div>
          <div className="float-chip chip-bottom">
            <span className="secure-check">
              <Check size={13} />
            </span>{" "}
            Files stay yours
          </div>
          <div className="workspace-card">
            <div className="workspace-topline">
              <div>
                <span className="workspace-kicker">YOUR WORKSPACE</span>
                <h2>What are we working on?</h2>
              </div>
              <span className="workspace-menu" aria-hidden="true">
                •••
              </span>
            </div>
            <div className="mock-dropzone">
              <div className="upload-symbol">
                <FileArchive size={24} strokeWidth={1.8} />
              </div>
              <strong>Your next file, made easy</strong>
              <span>Choose a tool below to get started</span>
              <span className="dropzone-ornament">
                <ArrowDown size={16} />
              </span>
            </div>
            <div className="workspace-divider">
              <span>POPULAR RIGHT NOW</span>
              <span className="divider-line" />
            </div>
            <div className="mini-tool-list">
              {quickTools.slice(0, 3).map((tool) => {
                const Icon = tool.icon
                return (
                  <div className="mini-tool" key={tool.title}>
                    <span className={`mini-tool-icon ${tool.tint}`}>
                      <Icon size={17} />
                    </span>
                    <span className="mini-tool-copy">
                      <strong>{tool.title}</strong>
                      <small>{tool.detail}</small>
                    </span>
                    <ChevronRight size={16} className="mini-chevron" />
                  </div>
                )
              })}
            </div>
            <div className="workspace-foot">
              <LockKeyhole size={13} /> Secure, simple, and ready for your files
            </div>
          </div>
          <div className="hero-spark spark-a">✳</div>
          <div className="hero-spark spark-b">✦</div>
        </div>
      </section>

      <section className="trust-strip" aria-label="Product principles">
        <div data-reveal>
          <span className="trust-icon trust-purple">
            <LockKeyhole size={17} />
          </span>
          <span>
            <strong>Privacy comes first</strong>
            <small>Your files are yours.</small>
          </span>
        </div>
        <div data-reveal>
          <span className="trust-icon trust-yellow">
            <WandSparkles size={17} />
          </span>
          <span>
            <strong>Simple by design</strong>
            <small>No learning curve.</small>
          </span>
        </div>
        <div data-reveal>
          <span className="trust-icon trust-green">
            <Check size={17} />
          </span>
          <span>
            <strong>Made for real life</strong>
            <small>Useful tools, no fuss.</small>
          </span>
        </div>
      </section>

      <section className="section tools-section" id="tools">
        <div className="section-heading" data-reveal>
          <div>
            <div className="eyebrow section-eyebrow">A TOOL FOR THAT</div>
            <h2>What do you need to do?</h2>
          </div>
          <p>Start with the kind of file. We’ll make the next step feel easy.</p>
        </div>
        <div className="category-grid">
          {categories.map((category) => {
            const Icon = category.icon
            const comingSoon = category.count === "Coming soon"
            return (
              <Link
                href={category.href}
                className={comingSoon ? "category-card category-coming" : "category-card"}
                key={category.id}
                data-reveal
              >
                <span className={`category-icon ${category.tint}`}>
                  <Icon size={22} strokeWidth={1.8} />
                </span>
                <span className="category-name">
                  {category.name}
                  <ArrowUpRight size={16} aria-hidden="true" />
                </span>
                <span className="category-detail">{category.detail}</span>
                <span className="category-count">{category.count}</span>
              </Link>
            )
          })}
        </div>
      </section>

      <section className="popular-section" id="popular-tools">
        <div className="section popular-inner">
          <div className="section-heading popular-heading" data-reveal>
            <div>
              <div className="eyebrow section-eyebrow">A GOOD PLACE TO START</div>
              <h2>Everyday favorites</h2>
            </div>
            <Link href="/tools" className="text-link">
              See all tools <ArrowRight size={16} />
            </Link>
          </div>
          <div className="quick-grid">
            {quickTools.map((tool) => {
              const Icon = tool.icon
              return (
                <Link href={tool.href} className="quick-card" key={tool.title} data-reveal>
                  <span className={`quick-icon ${tool.tint}`}>
                    <Icon size={20} strokeWidth={1.8} />
                  </span>
                  <span>
                    <strong>{tool.title}</strong>
                    <small>{tool.detail}</small>
                  </span>
                  <ArrowUpRight className="quick-arrow" size={17} />
                </Link>
              )
            })}
          </div>
        </div>
      </section>

      <section className="section how-section" id="how-it-works">
        <div className="how-intro" data-reveal>
          <div className="eyebrow section-eyebrow">THREE LITTLE STEPS</div>
          <h2>
            From file to
            <br />
            <span>finished.</span>
          </h2>
          <p>Less figuring things out. More getting things done.</p>
          <Link href="#tools" className="text-link">
            Find your tool <ArrowRight size={16} />
          </Link>
        </div>
        <div className="steps-list">
          <div className="step-item" data-reveal>
            <span className="step-number">01</span>
            <span className="step-icon lavender">
              <FileText size={20} />
            </span>
            <div>
              <h3>Pick a tool</h3>
              <p>Choose what you want to do and the file you’re starting with.</p>
            </div>
          </div>
          <div className="step-connector" />
          <div className="step-item" data-reveal>
            <span className="step-number">02</span>
            <span className="step-icon peach">
              <WandSparkles size={20} />
            </span>
            <div>
              <h3>Make it yours</h3>
              <p>Set things up just how you need them. Nothing extra to learn.</p>
            </div>
          </div>
          <div className="step-connector" />
          <div className="step-item" data-reveal>
            <span className="step-number">03</span>
            <span className="step-icon mint">
              <Check size={20} />
            </span>
            <div>
              <h3>Get on with your day</h3>
              <p>Your finished file is ready. Simple as that.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="privacy-section" id="privacy">
        <div className="privacy-card" data-reveal>
          <div className="privacy-graphic">
            <div className="privacy-halo" />
            <span>
              <LockKeyhole size={31} strokeWidth={1.7} />
            </span>
            <i className="privacy-star star-one">✦</i>
            <i className="privacy-star star-two">✧</i>
          </div>
          <div className="privacy-copy">
            <div className="eyebrow">YOUR FILES ARE PERSONAL</div>
            <h2>
              Good tools respect
              <br />
              your <span>space.</span>
            </h2>
            <p>
              We believe file tools should feel useful and trustworthy. Privacy isn’t an extra
              setting—it’s part of a good experience.
            </p>
            <div className="privacy-points">
              <span>
                <Check size={15} /> Clear, thoughtful design
              </span>
              <span>
                <Check size={15} /> Your work stays yours
              </span>
            </div>
          </div>
          <div className="privacy-decoration" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      </section>

      <section className="closing-section" data-reveal>
        <div className="closing-spark">
          <Sparkles size={22} />
        </div>
        <h2>
          Ready to make file tasks
          <br />
          <span>a little less task-y?</span>
        </h2>
        <p>Your next useful tool is just around the corner.</p>
        <Link href="#tools" className="button-primary">
          Explore the tools <ArrowRight size={17} />
        </Link>
      </section>
    </main>
  )
}
