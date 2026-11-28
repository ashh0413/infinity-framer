import * as FramerLib from "framer"
import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"

// Framer's router hooks (present at runtime; not in the public typings). Fall back to no-ops if missing.
const useRouterSafe: () => any = (FramerLib as any).useRouter || (() => null)
const useRouteIdSafe: () => string | undefined = (FramerLib as any).useCurrentRouteId || (() => undefined)
import { animate, motion, useMotionValue, useSpring } from "framer-motion"
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react"

interface NavLink {
    label: string
    href: string
}

interface PillNavProps {
    links: NavLink[]
    textColor: string
    activeTextColor: string
    highlightColor: string
    pillColor: string
    borderColor: string
    fontSize: number
    activeIndex: number
    style?: CSSProperties
}

const SPRING = { type: "spring" as const, stiffness: 420, damping: 34, mass: 0.8 }

/** Item with magnetic pull + rolling label */
function NavItem(props: {
    link: NavLink
    index: number
    lit: boolean
    color: string
    litColor: string
    fontSize: number
    onEnter: (i: number) => void
    onClick: (e: MouseEvent<HTMLAnchorElement>, href: string) => void
    register: (i: number, el: HTMLAnchorElement | null) => void
}) {
    const { link, index, lit, color, litColor, fontSize, onEnter, onClick, register } = props
    const x = useSpring(0, { stiffness: 300, damping: 20 })
    const y = useSpring(0, { stiffness: 300, damping: 20 })
    const [hover, setHover] = useState(false)

    return (
        <motion.a
            ref={(el) => register(index, el)}
            href={link.href}
            onClick={(e) => onClick(e, link.href)}
            onMouseEnter={() => {
                setHover(true)
                onEnter(index)
            }}
            onMouseLeave={() => {
                setHover(false)
                x.set(0)
                y.set(0)
            }}
            onMouseMove={(e) => {
                // magnetic pull toward the cursor (max ~5px)
                const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
                x.set(((e.clientX - (r.left + r.width / 2)) / r.width) * 10)
                y.set(((e.clientY - (r.top + r.height / 2)) / r.height) * 6)
            }}
            style={{
                x,
                y,
                position: "relative",
                zIndex: 1,
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44, // comfortable tap target
                boxSizing: "border-box",
                padding: "10px 22px",
                borderRadius: 999,
                textDecoration: "none",
                fontSize,
                fontWeight: 500,
                lineHeight: 1.2,
                color: lit ? litColor : color,
                transition: "color 0.25s ease",
                whiteSpace: "nowrap",
                cursor: "pointer",
            }}
        >
            {/* rolling label: the copy slides up on hover */}
            <span style={{ position: "relative", display: "inline-block", overflow: "hidden", height: "1.2em" }}>
                <motion.span
                    style={{ display: "block" }}
                    animate={{ y: hover ? "-50%" : "0%" }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                >
                    <span style={{ display: "block", height: "1.2em" }}>{link.label}</span>
                    <span aria-hidden style={{ display: "block", height: "1.2em" }}>
                        {link.label}
                    </span>
                </motion.span>
            </span>
        </motion.a>
    )
}

/**
 * Pill Nav — glass pill navigation with a spring-sliding highlight, rolling labels,
 * magnetic links and scroll-aware active section.
 *
 * @framerIntrinsicWidth 560
 * @framerIntrinsicHeight 56
 *
 * @framerSupportedLayoutWidth auto
 * @framerSupportedLayoutHeight auto
 */
export default function PillNav(props: PillNavProps) {
    const {
        links: rawLinks = [
            { label: "Home", href: "/" },
            { label: "About", href: "#about" },
            { label: "Services", href: "#services" },
            { label: "Projects", href: "#projects" },
            { label: "Blog", href: "#awards" },
            { label: "Contact", href: "#contact" },
        ],
        textColor = "#151515",
        activeTextColor = "#FFFFFF",
        highlightColor = "#0A58D0",
        pillColor = "rgba(255, 255, 255, 0.72)",
        borderColor = "rgba(21, 21, 21, 0.08)",
        fontSize = 16,
        activeIndex = -1,
    } = props

    // A link with no usable address gets one from its label (About → /about), so the nav keeps
    // working even if the stored link values are ever reset.
    const links = rawLinks.map((l) => {
        const label = (l.label || "").trim()
        const h = (l.href || "").trim()
        const isHome = /^home$/i.test(label)
        if (h && !(h === "/" && !isHome)) return { ...l, href: h }
        return { ...l, href: isHome ? "/" : "/" + label.toLowerCase().replace(/\s+/g, "-") }
    })

    const isStatic = useIsStaticRenderer()
    // Framer's page router: works on the live site and inside Framer Preview, where the URL is not the page path
    const router: any = useRouterSafe()
    const routeId: string | undefined = useRouteIdSafe()
    const norm = (p: string) => p.replace(/\/$/, "") || "/"
    const routeFor = (href: string) => {
        const routes = router?.routes || {}
        return Object.keys(routes).find((id) => routes[id]?.path && norm(routes[id].path) === norm(href))
    }
    const currentPath = (): string => {
        const r = routeId && router?.routes?.[routeId]
        if (r?.path) return norm(r.path)
        return typeof window === "undefined" ? "/" : norm(window.location.pathname)
    }
    const itemRefs = useRef<(HTMLAnchorElement | null)[]>([])
    const [hovered, setHovered] = useState<number | null>(null)
    // the page's own link is active from the first render (canvas, SSR); -1 = work it out from the URL
    const [active, setActive] = useState<number>(activeIndex >= 0 ? activeIndex : 0)
    const hx = useMotionValue(0)
    const hw = useMotionValue(0)
    const ho = useMotionValue(isStatic ? 1 : 0)
    const placed = useRef(false)

    const target = hovered ?? active

    // move the highlight under the target item
    useEffect(() => {
        const el = itemRefs.current[target]
        if (!el) return
        const left = el.offsetLeft
        const width = el.offsetWidth
        if (!placed.current || isStatic) {
            hx.set(left)
            hw.set(width)
            placed.current = true
        } else {
            animate(hx, left, SPRING)
            animate(hw, width, SPRING)
        }
        animate(ho, 1, { duration: 0.25 })
    }, [target, links.length, fontSize])

    // keep the highlight aligned if fonts load late or the window resizes
    useEffect(() => {
        if (typeof window === "undefined") return
        const sync = () => {
            const el = itemRefs.current[hovered ?? active]
            if (el) {
                hx.set(el.offsetLeft)
                hw.set(el.offsetWidth)
            }
        }
        const ro = new ResizeObserver(sync)
        itemRefs.current.forEach((el) => el && ro.observe(el))
        return () => ro.disconnect()
    }, [hovered, active, links.length])

    // scroll-spy: highlight rests on the section currently in view
    useEffect(() => {
        if (isStatic || typeof window === "undefined") return
        const ids = links.map((l) => (l.href.includes("#") ? l.href.split("#")[1] : ""))
        let raf = 0
        const update = () => {
            raf = 0
            const probe = window.innerHeight * 0.35
            let best = 0
            ids.forEach((id, i) => {
                if (!id) return
                const el = document.getElementById(id)
                if (!el) return
                const r = el.getBoundingClientRect()
                if (r.top <= probe && r.bottom > probe) best = i
            })
            if (window.scrollY < 200) best = Math.max(0, ids.findIndex((id) => !id))
            // on inner pages, highlight the link that points to the current page (e.g. /about)
            // the page's own Active Page setting always wins
            if (activeIndex >= 0) {
                setActive(activeIndex)
                return
            }
            const path = currentPath()
            const pageIdx = links.findIndex((l) => !l.href.includes("#") && ((l.href.replace(/\/$/, "") || "/") === path || (l.href.length > 1 && path.startsWith(l.href.replace(/\/$/, "") + "/"))))
            if (path !== "/" && pageIdx >= 0) best = pageIdx
            else if (activeIndex >= 0 && ids.every((id) => !id)) best = activeIndex
            setActive(best)
        }
        const onScroll = () => {
            if (!raf) raf = requestAnimationFrame(update)
        }
        update()
        window.addEventListener("scroll", onScroll, { passive: true })
        return () => {
            window.removeEventListener("scroll", onScroll)
            if (raf) cancelAnimationFrame(raf)
        }
    }, [links.map((l) => l.href).join("|"), isStatic, activeIndex, routeId])

    const handleClick = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
        if (typeof window === "undefined") return
        const hash = href.includes("#") ? href.split("#")[1] : ""
        if (hash) {
            const el = document.getElementById(hash)
            if (el) {
                e.preventDefault()
                el.scrollIntoView({ behavior: "smooth", block: "start" })
                history.replaceState(null, "", `#${hash}`)
            }
        } else if (norm(href) === currentPath()) {
            // already on this page: just scroll back to the top
            e.preventDefault()
            window.scrollTo({ top: 0, behavior: "smooth" })
        } else {
            const id = routeFor(href)
            if (id && router?.navigate) {
                e.preventDefault()
                router.navigate(id, "")
            }
        }
    }

    return (
        <nav
            aria-label="Main"
            onMouseLeave={() => setHovered(null)}
            style={{
                ...props.style,
                position: "relative",
                display: "inline-flex",
                alignItems: "center",
                gap: 2,
                padding: 6,
                borderRadius: 999,
                background: pillColor,
                border: `1px solid ${borderColor}`,
                backdropFilter: "blur(14px) saturate(160%)",
                WebkitBackdropFilter: "blur(14px) saturate(160%)",
                fontFamily: '"Roboto", "Roboto Placeholder", sans-serif',
                minWidth: "max-content",
            }}
        >
            <motion.span
                aria-hidden
                style={{
                    position: "absolute",
                    top: 6,
                    bottom: 6,
                    left: 0,
                    x: hx,
                    width: hw,
                    opacity: ho,
                    borderRadius: 999,
                    background: highlightColor,
                    zIndex: 0,
                }}
            />
            {links.map((link, i) => (
                <NavItem
                    key={i}
                    link={link}
                    index={i}
                    lit={i === target}
                    color={textColor}
                    litColor={activeTextColor}
                    fontSize={fontSize}
                    onEnter={setHovered}
                    onClick={handleClick}
                    register={(idx, el) => (itemRefs.current[idx] = el)}
                />
            ))}
        </nav>
    )
}

addPropertyControls(PillNav, {
    links: {
        type: ControlType.Array,
        title: "Links",
        control: {
            type: ControlType.Object,
            controls: {
                label: { type: ControlType.String, title: "Label", defaultValue: "Link" },
                href: { type: ControlType.String, title: "Link", defaultValue: "/", description: "A page path like /about, or a section like #about" },
            },
        },
        defaultValue: [
            { label: "Home", href: "/" },
            { label: "About", href: "#about" },
            { label: "Services", href: "#services" },
            { label: "Projects", href: "#projects" },
            { label: "Blog", href: "#awards" },
            { label: "Contact", href: "#contact" },
        ],
        maxCount: 8,
    },
    activeIndex: {
        type: ControlType.Number,
        title: "Active Link",
        defaultValue: -1,
        min: -1,
        max: 7,
        step: 1,
        displayStepper: true,
        description: "Which link is highlighted on this page (0 = first). -1 = detect from the page URL.",
    },
    fontSize: { type: ControlType.Number, title: "Font Size", defaultValue: 16, min: 12, max: 24, step: 1, unit: "px" },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#151515" },
    activeTextColor: { type: ControlType.Color, title: "Active Text", defaultValue: "#FFFFFF" },
    highlightColor: { type: ControlType.Color, title: "Highlight", defaultValue: "#0A58D0" },
    pillColor: { type: ControlType.Color, title: "Pill", defaultValue: "rgba(255, 255, 255, 0.72)" },
    borderColor: { type: ControlType.Color, title: "Border", defaultValue: "rgba(21, 21, 21, 0.08)" },
})
