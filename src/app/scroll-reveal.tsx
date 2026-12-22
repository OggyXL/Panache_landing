"use client"

import { useEffect } from "react"

export default function ScrollReveal() {
  useEffect(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"))
    const showAll = () => targets.forEach((target) => target.classList.add("is-visible"))

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      showAll()
      return
    }

    document.body.classList.add("motion-ready")

    if (!("IntersectionObserver" in window)) {
      showAll()
      return () => document.body.classList.remove("motion-ready")
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible")
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.12, rootMargin: "0px 0px -32px 0px" },
    )

    targets.forEach((target) => observer.observe(target))
    return () => {
      observer.disconnect()
      document.body.classList.remove("motion-ready")
    }
  }, [])

  return null
}
