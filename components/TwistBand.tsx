import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import * as THREE from "https://esm.sh/three@0.160.0"

interface ProjectLink {
    title: string
    link: string
    image?: string
}

interface TwistBandProps {
    projectList?: ReactNode
    pillColor: string
    pillTextColor: string
    background: string
    cardCount: number
    radius: number
    tilt: number
    twist: number
    autoSpeed: number
    hint: string
    hintBottom: number
    labelColor: string
    borderWidth: number
    borderColor: string
    pattern: boolean
    patternOpacity: number
    intro?: boolean
    introDuration: number
    introOncePerSession?: boolean
    brand: string
    brandAccent: string
    accentColor: string
    style?: CSSProperties
}

const INTRO_KEY = "agenciex-loader-seen"

// the intro already ran (or was skipped) in this tab without a reload
function playedInThisTab(): boolean {
    return !!(window as any).__agxIntroPlayed
}

// true when this page was reached by navigating inside the site, not loaded directly
function arrivedFromAnotherPage(): boolean {
    try {
        const nav = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined
        if (!nav?.name) return false
        const strip = (p: string) => p.replace(/\/+$/, "") || "/"
        return strip(new URL(nav.name).pathname) !== strip(window.location.pathname)
    } catch (e) {
        return false
    }
}
const TEX_W = 640
const TEX_H = 760

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
}

function makeCanvas() {
    const c = document.createElement("canvas")
    c.width = TEX_W
    c.height = TEX_H
    return c
}

// optional inset border drawn on every card (width in texture px)
let cardBorder = { w: 0, color: "#FFFFFF" }

function drawPhoto(img: HTMLImageElement | null, fallback: string) {
    const c = makeCanvas()
    const ctx = c.getContext("2d")!
    roundRect(ctx, 0, 0, TEX_W, TEX_H, 56)
    ctx.save()
    ctx.clip()
    ctx.fillStyle = fallback
    ctx.fillRect(0, 0, TEX_W, TEX_H)
    if (img && img.naturalWidth) {
        const s = Math.max(TEX_W / img.naturalWidth, TEX_H / img.naturalHeight)
        const w = img.naturalWidth * s
        const h = img.naturalHeight * s
        try {
            ctx.drawImage(img, (TEX_W - w) / 2, (TEX_H - h) / 2, w, h)
        } catch (e) {}
    }
    ctx.restore()
    if (cardBorder.w > 0) {
        const b = cardBorder.w
        roundRect(ctx, b / 2, b / 2, TEX_W - b, TEX_H - b, Math.max(0, 56 - b / 2))
        ctx.lineWidth = b
        ctx.strokeStyle = cardBorder.color
        ctx.stroke()
    }
    return c
}

// Framer passes color styles as CSS variables (e.g. "var(--token-…, #0A58D0)"); canvas needs a real color
function resolveColor(value: string, el: Element | null, fallback: string) {
    if (!value) return fallback
    const m = value.match(/^var\(\s*(--[^,\s)]+)\s*(?:,\s*([^)]+))?\)$/)
    if (!m) return value
    if (typeof window !== "undefined") {
        const targets = [el, document.body, document.documentElement].filter(Boolean) as Element[]
        for (const t of targets) {
            const v = getComputedStyle(t).getPropertyValue(m[1]).trim()
            if (v) return v
        }
    }
    return m[2]?.trim() || fallback
}

// covers stay decoded in memory, so coming back to the page draws them at once instead of grey placeholders
const imageCache = new Map<string, HTMLImageElement>()
// the band picks up where it was when visitors return to the page
let savedRot: number | null = null
// the last project list read from the CMS, so a return visit builds the band once, with covers, instead of twice
let savedProjects: { title: string; link: string; image?: string }[] = []

function loadImage(src: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
        if (!src) return resolve(null)
        const cached = imageCache.get(src)
        if (cached) return resolve(cached)
        const img = new Image()
        img.crossOrigin = "anonymous"
        img.onload = () => {
            imageCache.set(src, img)
            resolve(img)
        }
        img.onerror = () => resolve(null)
        img.src = src
    })
}

/**
 * Twist Band — drag-to-spin 3D ring of curved cards
 *
 * @framerIntrinsicWidth 1440
 * @framerIntrinsicHeight 900
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 */
export default function TwistBand(props: TwistBandProps) {
    const {
        pillColor = "#FFFFFF",
        pillTextColor = "#151515",
        background = "#FFFFFF",
        cardCount = 10,
        radius = 4.2,
        tilt = 20,
        twist = 34,
        autoSpeed = 6,
        hint = "Drag to spin",
        hintBottom = 60,
        labelColor = "#151515",
        borderWidth = 0,
        borderColor = "#FFFFFF",
        pattern = true,
        intro = false,
        introDuration = 2.2,
        introOncePerSession = true,
        brand = "Agencie",
        brandAccent = "x",
        accentColor = "#0A58D0",
        patternOpacity = 0.14,
    } = props

    const isStatic = useIsStaticRenderer()
    // intro: on the first visit of a session the band starts small with colour-only cards while a counter runs,
    // then grows into the hero, the cards turn into project covers, and the rest of the page fades in
    const [introPhase, setIntroPhase] = useState<"load" | "grow" | "covers" | "reveal" | "done">(
        intro && !isStatic && !(typeof window !== "undefined" && (playedInThisTab() || arrivedFromAnotherPage())) ? "load" : "done"
    )
    const introRef = useRef(introPhase)
    introRef.current = introPhase
    const sceneReadyRef = useRef(false)
    const swapRef = useRef<() => void>(() => {})
    const countRef = useRef<HTMLSpanElement>(null)
    const barRef = useRef<HTMLSpanElement>(null)
    const metaRef = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (introRef.current !== "load" || isStatic || typeof window === "undefined") return
        // only when the visit starts on this page: never after navigating here inside the site,
        // and with Once per Visit, not again after a reload in the same browser session
        let seen = playedInThisTab() || arrivedFromAnotherPage()
        if (introOncePerSession) {
            try {
                seen = seen || sessionStorage.getItem(INTRO_KEY) === "1"
            } catch (e) {}
        }
        ;(window as any).__agxIntroPlayed = true
        if (seen) {
            setIntroPhase("done")
            return
        }
        const root = document.documentElement
        const prevOverflow = root.style.overflow
        root.style.overflow = "hidden"
        window.scrollTo(0, 0)
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        const total = (reduce ? 0.8 : Math.max(0.8, introDuration)) * 1000
        const t0 = performance.now()
        const timers: number[] = []
        let raf = 0
        const ease = (t: number) => 1 - Math.pow(1 - t, 3)
        const tick = (now: number) => {
            // hold at 90% until the 3D band is on screen (give up waiting after 6s)
            const ready = sceneReadyRef.current || now - t0 > 6000
            const t = Math.min(1, (now - t0) / total)
            const shown = ready ? t : Math.min(t, 0.9)
            if (countRef.current) countRef.current.textContent = String(Math.round(ease(shown) * 100)).padStart(2, "0")
            if (barRef.current) barRef.current.style.transform = `scaleX(${ease(shown)})`
            if (t < 1 || !ready) {
                raf = requestAnimationFrame(tick)
                return
            }
            try {
                sessionStorage.setItem(INTRO_KEY, "1")
            } catch (e) {}
            // hold a beat at 100%, grow into the hero, swap the covers in a wave, then fade the page in
            const hold = reduce ? 100 : 450
            const grow = reduce ? 150 : 1600
            const fade = reduce ? 300 : 1000
            // the covers start appearing as soon as the band starts growing, so it reads as one continuous move
            // covers begin fading in part-way through the grow (front cards first), each over 0.7s
            const coversAt = hold + Math.round(grow * 0.45)
            const coversEnd = coversAt + (reduce ? 0 : 11 * 90) + 700
            const revealAt = Math.max(hold + grow, coversEnd) + 100
            timers.push(window.setTimeout(() => setIntroPhase("grow"), hold))
            timers.push(
                window.setTimeout(() => {
                    setIntroPhase("covers")
                    swapRef.current()
                }, coversAt)
            )
            timers.push(window.setTimeout(() => setIntroPhase("reveal"), revealAt))
            timers.push(
                window.setTimeout(() => {
                    setIntroPhase("done")
                    root.style.overflow = prevOverflow
                }, revealAt + fade)
            )
        }
        raf = requestAnimationFrame(tick)
        return () => {
            cancelAnimationFrame(raf)
            timers.forEach((t) => window.clearTimeout(t))
            root.style.overflow = prevOverflow
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
    const mountRef = useRef<HTMLDivElement>(null)
    const pillRef = useRef<HTMLDivElement>(null)
    // latest project list, read inside the 3D loop without restarting the scene
    // projects come from a connected CMS Collection List (newest first)
    const listRef = useRef<HTMLDivElement>(null)
    const [cmsProjects, setCmsProjects] = useState<ProjectLink[]>(() => (isStatic ? [] : savedProjects))
    const hasList = !!props.projectList && (!Array.isArray(props.projectList) || props.projectList.length > 0)
    useEffect(() => {
        const box = listRef.current
        if (!box || typeof MutationObserver === "undefined") return
        // compare projects without the image size query, which can differ between visits for the same cover
        const keyOf = (list: ProjectLink[]) => JSON.stringify(list.map((p) => [p.title, p.link, (p.image || "").split("?")[0]]))
        let last = isStatic ? "" : keyOf(savedProjects)
        let t = 0
        const read = () => {
            t = 0
            const out: ProjectLink[] = []
            box.querySelectorAll("a").forEach((a) => {
                const title = (a.textContent || "").replace(/\s+/g, " ").trim()
                const img = a.querySelector("img") as HTMLImageElement | null
                const image = img ? img.currentSrc || img.src || "" : ""
                if (title) out.push({ title, link: a.getAttribute("href") || "", image })
            })
            // an empty read while the list is still rendering keeps the remembered projects
            if (!out.length && last && last !== "[]") return
            const key = keyOf(out)
            if (key !== last) {
                last = key
                if (!isStatic && out.length) savedProjects = out
                setCmsProjects(out)
            }
        }
        read()
        // the list renders (and re-renders when the CMS changes) after this component, so watch it
        const mo = new MutationObserver(() => {
            if (!t) t = window.setTimeout(read, 120)
        })
        mo.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ["href", "src"], characterData: true })
        return () => {
            mo.disconnect()
            if (t) window.clearTimeout(t)
        }
    }, [hasList])
    const projectsRef = useRef<ProjectLink[]>(cmsProjects)
    projectsRef.current = cmsProjects
    // each card shows a project cover, newest first, repeating if there are more cards than projects
    const imageList: string[] = cmsProjects.map((p) => p.image || "")

    useEffect(() => {
        if (typeof window === "undefined") return
        const mount = mountRef.current
        if (!mount) return
        let disposed = false
        let raf = 0
        // a front card is ~280px wide on screen against a 640px texture, so scale the border to read in screen px
        cardBorder = { w: Math.max(0, borderWidth) * (TEX_W / 280), color: resolveColor(borderColor, mount, "#FFFFFF") }

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.outputColorSpace = THREE.SRGBColorSpace
        mount.appendChild(renderer.domElement)
        renderer.domElement.style.display = "block"
        renderer.domElement.style.width = "100%"
        renderer.domElement.style.height = "100%"
        // outside the intro, keep the band hidden until its covers are drawn and its size has settled, then fade it in
        const fadeIn = !isStatic && introRef.current === "done"
        let revealed = !fadeIn
        let pendingCovers = 0
        let lastResize = performance.now()
        if (fadeIn) {
            renderer.domElement.style.opacity = "0"
            renderer.domElement.style.transition = "opacity 0.45s ease"
        }
        const reveal = () => {
            if (revealed) return
            revealed = true
            renderer.domElement.style.opacity = "1"
        }
        const revealTimer = fadeIn ? window.setTimeout(reveal, 1500) : 0

        const scene = new THREE.Scene()
        const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100)
        camera.position.set(0, 0.2, 17)

        const ring = new THREE.Group()
        scene.add(ring)

        const N = Math.max(6, Math.round(cardCount))
        const covers = Array.from({ length: N }, (_, i) => (imageList.length ? imageList[i % imageList.length] : "") || "")
        const SEG = 24
        const step = (Math.PI * 2) / N
        const span = step * 0.965 // cards almost touching
        const cardH = ((2 * Math.PI * radius) / N) * 0.9

        const textures: THREE.Texture[] = []
        const materials: THREE.Material[] = []
        const cards: { mesh: THREE.Mesh; base: number; uv0: Float32Array }[] = []
        const geoms: THREE.BufferGeometry[] = []

        const makeTex = (canvas: HTMLCanvasElement) => {
            const t = new THREE.CanvasTexture(canvas)
            t.colorSpace = THREE.SRGBColorSpace
            t.anisotropy = 8
            textures.push(t)
            return t
        }

        const introColors = [resolveColor(accentColor, mount, "#0A58D0"), resolveColor(labelColor, mount, "#151515"), "#F3EDE4"]
        const swaps: (() => void)[] = []
        // cover layers that fade in over the colour cards during the intro
        const fades: { mats: THREE.MeshBasicMaterial[]; start: number }[] = []
        for (let i = 0; i < N; i++) {
            const g = new THREE.PlaneGeometry(1, 1, SEG, 1)
            geoms.push(g)
            // the cover draws straight away when it is already in memory, otherwise a neutral placeholder until it loads
            const src = covers[i]
            const cached = src ? imageCache.get(src) : undefined
            const coverTex = makeTex(drawPhoto(cached ?? null, "#E4E4E4"))
            if (src && !cached) {
                pendingCovers++
                loadImage(src).then((img) => {
                    pendingCovers--
                    if (disposed || !img) return
                    ;(coverTex as THREE.CanvasTexture).image = drawPhoto(img, "#E4E4E4")
                    coverTex.needsUpdate = true
                    if (isStatic) renderer.render(scene, camera)
                })
            }
            // during the intro the cards are plain brand colours; they switch to covers when the band reaches full size
            const inIntro = introRef.current === "load" || introRef.current === "grow"
            const map = inIntro ? makeTex(drawPhoto(null, introColors[i % introColors.length])) : coverTex
            const m = new THREE.MeshBasicMaterial({ map, side: THREE.FrontSide, transparent: true, alphaTest: 0.5 })
            materials.push(m)
            const mesh = new THREE.Mesh(g, m)
            mesh.userData.card = i
            ring.add(mesh)
            // back face shares positions but mirrors the UVs so the artwork reads correctly from inside the ring
            const gb = new THREE.BufferGeometry()
            gb.setAttribute("position", g.attributes.position)
            const uv = (g.attributes.uv as THREE.BufferAttribute).clone()
            for (let j = 0; j < uv.count; j++) uv.setX(j, 1 - uv.getX(j))
            gb.setAttribute("uv", uv)
            gb.setIndex(g.index)
            geoms.push(gb)
            const mb = new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, transparent: true, alphaTest: 0.5 })
            materials.push(mb)
            const back = new THREE.Mesh(gb, mb)
            if (inIntro) {
                // the cover sits on top of the colour card (same bent geometry) and fades in when its turn comes
                const oc = new THREE.MeshBasicMaterial({ map: coverTex, side: THREE.FrontSide, transparent: true, opacity: 0, depthWrite: false })
                const ob = new THREE.MeshBasicMaterial({ map: coverTex, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false })
                materials.push(oc, ob)
                const om = new THREE.Mesh(g, oc)
                const omb = new THREE.Mesh(gb, ob)
                om.userData.card = i
                omb.userData.card = i
                om.renderOrder = omb.renderOrder = 1
                om.frustumCulled = omb.frustumCulled = false
                ring.add(om)
                ring.add(omb)
                const fade = { mats: [oc, ob], start: -1 }
                fades[i] = fade
                swaps.push(() => {
                    if (fade.start < 0) fade.start = performance.now()
                })
            } else swaps.push(() => {})
            back.userData.card = i
            back.frustumCulled = false
            mesh.frustumCulled = false
            ring.add(back)
            // remember each vertex's original (u, v) once — positions get overwritten every frame
            const p0 = g.attributes.position as THREE.BufferAttribute
            const uv0 = new Float32Array(p0.count * 2)
            for (let j = 0; j < p0.count; j++) {
                uv0[j * 2] = p0.getX(j) + 0.5
                uv0[j * 2 + 1] = p0.getY(j)
            }
            cards.push({ mesh, base: i * step, uv0 })
        }

        // Bend every card around the ring and give the whole band a smooth ribbon twist + wave (world space)
        const tw = (twist * Math.PI) / 180
        const layout = (rot: number) => {
            for (const { mesh, base, uv0 } of cards) {
                const pos = (mesh.geometry as THREE.BufferGeometry).attributes.position as THREE.BufferAttribute
                for (let j = 0; j < pos.count; j++) {
                    const u = uv0[j * 2] // 0..1 along the card
                    const v = uv0[j * 2 + 1] // -0.5..0.5 across the card
                    const phi = base + rot + (u - 0.5) * span
                    const sx = Math.sin(phi)
                    const cz = Math.cos(phi)
                    // lean of the band: both ends of the ring flare outward at the top, the front/back stay upright
                    const alpha = tw * sx * sx
                    // gentle vertical wave so the band rises and falls as it goes round
                    const wave = radius * 0.09 * Math.sin(2 * phi + 0.6)
                    const h = v * cardH
                    pos.setXYZ(j, radius * sx + h * Math.sin(alpha) * sx, wave + h * Math.cos(alpha), radius * cz + h * Math.sin(alpha) * cz)
                }
                pos.needsUpdate = true
                mesh.geometry.computeBoundingSphere()
            }
        }

        const resize = () => {
            lastResize = performance.now()
            const w = mount.clientWidth || 1
            const h = mount.clientHeight || 1
            renderer.setSize(w, h, false)
            camera.aspect = w / h
            // keep the ring filling ~80% of the width on narrow screens
            // strong perspective: camera sits 3 radii from the ring centre (front cards ≈ 2× the back ones),
            // and the lens is sized so the ring spans ~80% of the width (or ~62% of the height on tall screens)
            const dist = radius * 3
            const halfW = radius / 0.6
            const halfH = Math.max(halfW / camera.aspect, radius * 1.05)
            camera.fov = (2 * Math.atan(halfH / dist) * 180) / Math.PI
            camera.position.set(0, 0, dist)
            camera.lookAt(0, 0, 0)
            camera.updateProjectionMatrix()
        }
        resize()
        const ro = new ResizeObserver(resize)
        ro.observe(mount)

        const baseTilt = (tilt * Math.PI) / 180
        let rot = savedRot ?? 0
        let vel = -(autoSpeed / 100) * 0.06
        // idle auto-spin; starts right → left and then follows the direction of the user's last drag
        let idle = -(autoSpeed / 100) * 0.06
        let dragDx = 0
        let dragging = false
        let lastX = 0
        let lastY = 0
        let tiltOffset = 0
        let tiltVel = 0
        // hover: which card is under the cursor (-1 = none); the spin pauses while a card is hovered
        let hoverIdx = -1
        let pointerIn = false
        let px = 0
        let py = 0
        let downX = 0
        let downY = 0
        let moved = 0
        const raycaster = new THREE.Raycaster()
        const ndc = new THREE.Vector2()
        const projectFor = (i: number) => {
            const list = (projectsRef.current || []).filter((p) => p && p.title)
            return list.length ? list[i % list.length] : null
        }
        const pickCard = () => {
            const r = renderer.domElement.getBoundingClientRect()
            if (!r.width || !r.height) return -1
            ndc.set(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1)
            raycaster.setFromCamera(ndc, camera)
            const hit = raycaster.intersectObjects(ring.children, false)[0]
            if (!hit) return -1
            const i = hit.object.userData.card as number
            // only the three cards facing the viewer (fully visible at the front) are linked
            const front = cards
                .map((c, k) => ({ k, z: Math.cos(c.base + rot) }))
                .sort((p, q) => q.z - p.z)
                .slice(0, 3)
                .map((p) => p.k)
            return front.includes(i) ? i : -1
        }
        // place the title pill next to the cursor, flipping sides near an edge so it never leaves the band
        const showPill = (i: number) => {
            const pill = pillRef.current
            if (!pill) return
            const p = i >= 0 ? projectFor(i) : null
            if (!p) {
                pill.style.opacity = "0"
                pill.style.transform = pill.style.transform.replace(/scale\([^)]*\)/, "") + " scale(0.92)"
                return
            }
            if (pill.textContent !== p.title) pill.textContent = p.title
            const r = mount.getBoundingClientRect()
            const pw = pill.offsetWidth
            const ph = pill.offsetHeight
            const mx = px - r.left
            const my = py - r.top
            const pad = 12
            let x = mx + 22
            if (x + pw > r.width - pad) x = mx - pw - 22
            let y = my + 22
            if (y + ph > r.height - pad) y = my - ph - 22
            x = Math.min(Math.max(pad, x), Math.max(pad, r.width - pw - pad))
            y = Math.min(Math.max(pad, y), Math.max(pad, r.height - ph - pad))
            pill.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1)`
            pill.style.opacity = "1"
        }
        const updateHover = () => {
            if (introRef.current !== "done") {
                hoverIdx = -1
                return
            }
            const i = pointerIn && !dragging ? pickCard() : -1
            const has = i >= 0 && !!projectFor(i)
            hoverIdx = has ? i : -1
            showPill(hoverIdx)
            renderer.domElement.style.cursor = dragging ? "grabbing" : has ? "pointer" : "grab"
        }

        const tmp = new THREE.Vector3()
        let fitW = 0
        let fitH = 0
        const recenter = (snap: boolean) => {
            // projected bounding box of every card vertex, in normalised device coords
            ring.updateMatrixWorld(true)
            let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
            for (const { mesh } of cards) {
                const pos = (mesh.geometry as THREE.BufferGeometry).attributes.position as THREE.BufferAttribute
                for (let j = 0; j < pos.count; j++) {
                    tmp.fromBufferAttribute(pos, j).applyMatrix4(mesh.matrixWorld).project(camera)
                    if (tmp.x < minX) minX = tmp.x
                    if (tmp.x > maxX) maxX = tmp.x
                    if (tmp.y < minY) minY = tmp.y
                    if (tmp.y > maxY) maxY = tmp.y
                }
            }
            const cx = (minX + maxX) / 2
            const cy = (minY + maxY) / 2
            // convert the NDC error into world units at the ring's depth and move the ring against it
            const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z
            const k = snap ? 1 : 0.08
            ring.position.x -= cx * halfH * camera.aspect * k
            ring.position.y -= cy * halfH * k
            // auto-fit: ring's true outer edges span ~82% of the width, leaving a margin on both sides, but never more than ~86% of the height
            const w = (maxX - minX) / 2
            const h = (maxY - minY) / 2
            if (w > 0 && h > 0) {
                // the ring's widest extent changes as it spins, so fit to the widest it has recently been
                fitW = Math.max(w, fitW * 0.995)
                fitH = Math.max(h, fitH * 0.995)
                // keep a clear margin on both sides: ~9% of the width, and never less than 40px
                const px = mount.clientWidth || 1
                const targetW = Math.min(0.82, 1 - (2 * 40) / px)
                const scale = Math.min(targetW / fitW, 0.86 / fitH)
                const s2 = 1 + (scale - 1) * (snap ? 1 : 0.08)
                const tanHalf = Math.tan((camera.fov * Math.PI) / 360) / s2
                camera.fov = Math.min(100, Math.max(5, (2 * Math.atan(tanHalf) * 180) / Math.PI))
                camera.updateProjectionMatrix()
            }
        }
        const apply = (t: number, snap = false) => {
            ring.rotation.x = baseTilt + tiltOffset + Math.sin(t * 0.0004) * 0.03
            ring.rotation.z = Math.sin(t * 0.0003) * 0.03
            layout(rot)
            recenter(snap)
            renderer.render(scene, camera)
        }

        if (isStatic) {
            rot = 0.35
            for (let i = 0; i < 6; i++) apply(0, true)
        } else {
            const el = renderer.domElement
            el.style.cursor = "grab"
            el.style.touchAction = "pan-y"
            const down = (e: PointerEvent) => {
                if (introRef.current !== "done") return
                dragging = true
                dragDx = 0
                downX = e.clientX
                downY = e.clientY
                moved = 0
                showPill(-1)
                lastX = e.clientX
                lastY = e.clientY
                el.style.cursor = "grabbing"
                el.setPointerCapture(e.pointerId)
            }
            const move = (e: PointerEvent) => {
                px = e.clientX
                py = e.clientY
                pointerIn = true
                if (!dragging) return
                moved = Math.max(moved, Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY))
                const dx = e.clientX - lastX
                const dy = e.clientY - lastY
                lastX = e.clientX
                lastY = e.clientY
                vel = dx * 0.006
                rot += vel
                dragDx += dx
                tiltVel = dy * 0.0015
                tiltOffset = Math.max(-0.25, Math.min(0.25, tiltOffset + tiltVel))
            }
            const up = (e: PointerEvent) => {
                // a clear left/right drag sets the direction the band keeps spinning in
                if (dragging && Math.abs(dragDx) > 8) idle = Math.sign(dragDx) * Math.abs(idle)
                const wasDrag = moved > 6
                dragging = false
                el.style.cursor = "grab"
                try {
                    el.releasePointerCapture(e.pointerId)
                } catch (err) {}
                // a click (not a drag) on a card opens its project
                if (!wasDrag && e.type === "pointerup") {
                    px = e.clientX
                    py = e.clientY
                    const i = pickCard()
                    const p = i >= 0 ? projectFor(i) : null
                    if (p && p.link) window.location.assign(p.link)
                }
            }
            const leave = () => {
                pointerIn = false
                if (!dragging) updateHover()
            }
            el.addEventListener("pointerdown", down)
            el.addEventListener("pointermove", move)
            el.addEventListener("pointerup", up)
            el.addEventListener("pointercancel", up)
            el.addEventListener("pointerleave", leave)

            let visible = true
            const io = new IntersectionObserver((entries) => {
                visible = entries[0]?.isIntersecting ?? true
            })
            io.observe(mount)

            const loop = (t: number) => {
                if (disposed) return
                raf = requestAnimationFrame(loop)
                if (!visible) return
                if (!dragging) updateHover()
                if (!dragging) {
                    // momentum eases back to the idle auto-spin, or to a stop while a card is hovered
                    vel += ((hoverIdx >= 0 ? 0 : idle) - vel) * (hoverIdx >= 0 ? 0.12 : 0.03)
                    rot += vel
                    tiltOffset *= 0.96
                }
                // cross-fade any covers that have started fading in
                const now = performance.now()
                for (const f of fades) {
                    if (!f || f.start < 0) continue
                    const o = Math.min(1, (now - f.start) / 700)
                    f.mats[0].opacity = f.mats[1].opacity = o
                }
                apply(t)
                // reveal once every cover is drawn and the size has been stable for a few frames
                if (!revealed && pendingCovers <= 0 && (imageList.length > 0 || !hasList) && now - lastResize > 150) reveal()
            }
            for (let i = 0; i < 6; i++) apply(0, true)
            raf = requestAnimationFrame(loop)
            sceneReadyRef.current = true
            // sit the intro wordmark just under the small band (its projected half-height, scaled like the band)
            if (metaRef.current) {
                const h = mount.clientHeight || 1
                // measure the band's lowest point on screen (normalised -1..1), then scale it like the intro band
                ring.updateMatrixWorld(true)
                let minY = 0
                for (const { mesh } of cards) {
                    const pos = (mesh.geometry as THREE.BufferGeometry).attributes.position as THREE.BufferAttribute
                    for (let j = 0; j < pos.count; j++) {
                        tmp.fromBufferAttribute(pos, j).applyMatrix4(mesh.matrixWorld).project(camera)
                        if (tmp.y < minY) minY = tmp.y
                    }
                }
                metaRef.current.style.top = `${Math.round(h / 2 + 0.3 * -minY * (h / 2) + 56)}px`
            }
            // turn the colour cards into covers in a quick wave, front cards first
            swapRef.current = () => {
                const order = cards
                    .map((c, k) => ({ k, z: Math.cos(c.base + rot) }))
                    .sort((p, q) => q.z - p.z)
                    .map((p) => p.k)
                order.forEach((k, n) => window.setTimeout(() => !disposed && swaps[k](), n * 90))
            }
            if (introRef.current === "covers" || introRef.current === "reveal" || introRef.current === "done") swaps.forEach((f) => f())

            const cleanupEvents = () => {
                el.removeEventListener("pointerdown", down)
                el.removeEventListener("pointermove", move)
                el.removeEventListener("pointerup", up)
                el.removeEventListener("pointercancel", up)
                el.removeEventListener("pointerleave", leave)
                io.disconnect()
            }
            ;(renderer as any).__cleanup = cleanupEvents
        }

        return () => {
            disposed = true
            if (!isStatic) savedRot = rot
            window.clearTimeout(revealTimer)
            cancelAnimationFrame(raf)
            ro.disconnect()
            ;(renderer as any).__cleanup?.()
            geoms.forEach((g) => g.dispose())
            materials.forEach((m) => m.dispose())
            textures.forEach((t) => t.dispose())
            renderer.dispose()
            if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement)
        }
    }, [isStatic, imageList.join("|"), cardCount, radius, tilt, twist, autoSpeed, borderWidth, borderColor])

    const label: CSSProperties = {
        position: "absolute",
        display: "flex",
        alignItems: "center",
        gap: 10,
        fontFamily: "Roboto, Helvetica, Arial, sans-serif",
        fontSize: 11,
        fontWeight: 500,
        letterSpacing: "0.14em",
        textTransform: "uppercase",
        color: labelColor,
        maxWidth: "40%",
        lineHeight: 1.5,
        pointerEvents: "none",
        zIndex: 2,
    }
    const dot = <span style={{ flexShrink: 0, width: 5, height: 5, borderRadius: 5, background: labelColor, display: "inline-block" }} />

    return (
        <section
            aria-label="Twist Band interactive showcase"
            style={{ ...props.style, position: "relative", width: "100%", height: "100%", overflow: "hidden", background }}
        >
            {/* dot grid that fades toward the edges */}
            {pattern && (
                <div
                    aria-hidden
                    style={{
                        position: "absolute",
                        inset: 0,
                        pointerEvents: "none",
                        opacity: patternOpacity,
                        backgroundImage: `radial-gradient(circle, ${labelColor} 1.4px, transparent 2px)`,
                        backgroundSize: "24px 24px",
                        backgroundPosition: "center center",
                        WebkitMaskImage: "radial-gradient(ellipse 70% 70% at 50% 50%, #000 35%, transparent 100%)",
                        maskImage: "radial-gradient(ellipse 70% 70% at 50% 50%, #000 35%, transparent 100%)",
                    }}
                />
            )}
            {/* floor shadow */}
            <div
                style={{
                    position: "absolute",
                    left: "15%",
                    right: "15%",
                    top: "58%",
                    height: "20%",
                    background: "radial-gradient(50% 50% at 50% 50%, rgba(21,21,21,0.10) 0%, rgba(21,21,21,0.035) 50%, rgba(0,0,0,0) 100%)",
                    pointerEvents: "none",
                }}
            />
            <div
                ref={mountRef}
                className="agx-mount"
                style={{
                    position: "absolute",
                    inset: 0,
                    zIndex: introPhase !== "done" ? 9999 : undefined,
                    transform: introPhase === "load" ? "scale(0.3)" : "none",
                    transition: "transform 1.6s cubic-bezier(0.65, 0, 0.25, 1)",
                }}
            />
            {intro && !isStatic && (
                <>
                    <style>{`@keyframes agxFail{to{opacity:0;visibility:hidden}}.agx-intro{animation:agxFail .5s ease 12s forwards}html.agx-seen .agx-intro{display:none!important}html.agx-seen .agx-mount{transform:none!important;z-index:auto!important}`}</style>
                    {/* runs while the HTML is parsed: returning visitors this session skip the intro with no flash */}
                    {introOncePerSession && (
                        <script dangerouslySetInnerHTML={{ __html: `try{if(sessionStorage.getItem("${INTRO_KEY}")==="1")document.documentElement.classList.add("agx-seen")}catch(e){}` }} />
                    )}
                </>
            )}
            {introPhase !== "done" && (
                <>
                    {/* backdrop that hides the rest of the page until the band has grown into the hero */}
                    <div
                        className="agx-intro"
                        aria-hidden
                        style={{
                            position: "fixed",
                            inset: 0,
                            zIndex: 9998,
                            background,
                            opacity: introPhase === "reveal" ? 0 : 1,
                            transition: "opacity 1s ease",
                        }}
                    >
                        <div
                            style={{
                                position: "absolute",
                                inset: 0,
                                opacity: patternOpacity,
                                backgroundImage: `radial-gradient(circle, ${labelColor} 1.4px, transparent 2px)`,
                                backgroundSize: "24px 24px",
                                WebkitMaskImage: "radial-gradient(ellipse 70% 70% at 50% 50%, #000 35%, transparent 100%)",
                                maskImage: "radial-gradient(ellipse 70% 70% at 50% 50%, #000 35%, transparent 100%)",
                            }}
                        />
                    </div>
                    <div
                        className="agx-intro"
                        ref={metaRef}
                        role="status"
                        aria-label="Loading"
                        style={{
                            position: "absolute",
                            left: 0,
                            right: 0,
                            top: "64%",
                            zIndex: 9999,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 16,
                            color: labelColor,
                            fontFamily: '"Roboto", "Roboto Placeholder", sans-serif',
                            opacity: introPhase === "load" ? 1 : 0,
                            transition: "opacity 0.4s ease",
                            pointerEvents: "none",
                        }}
                    >
                        <div style={{ fontSize: 32, fontWeight: 600, letterSpacing: "-0.03em", lineHeight: 1 }}>
                            {brand}
                            <span style={{ color: accentColor }}>{brandAccent}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                            <span style={{ position: "relative", width: 160, height: 2, borderRadius: 2, overflow: "hidden" }}>
                                <span style={{ position: "absolute", inset: 0, background: labelColor, opacity: 0.12 }} />
                                <span ref={barRef} style={{ position: "absolute", inset: 0, background: accentColor, transform: "scaleX(0)", transformOrigin: "0 50%" }} />
                            </span>
                            <span style={{ fontSize: 13, fontWeight: 500, letterSpacing: "0.08em", fontVariantNumeric: "tabular-nums", minWidth: 34 }}>
                                <span ref={countRef}>00</span>%
                            </span>
                        </div>
                    </div>
                </>
            )}
            {/* the cards live in a WebGL canvas, so keep real links for keyboard and screen-reader users */}
            {/* connected CMS list: kept in the page (real links for keyboard and screen readers) but visually hidden */}
            {hasList && (
                <div ref={listRef} style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" }}>
                    {props.projectList}
                </div>
            )}
            {/* project title shown next to the cursor while a card is hovered */}
            <div
                ref={pillRef}
                aria-hidden
                style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    zIndex: 4,
                    opacity: 0,
                    transform: "translate3d(0px, 0px, 0) scale(0.92)",
                    transition: "opacity 0.2s ease, transform 0.12s ease-out",
                    pointerEvents: "none",
                    background: pillColor,
                    color: pillTextColor,
                    borderRadius: 100,
                    padding: "10px 28px",
                    whiteSpace: "nowrap",
                    fontFamily: '"Roboto", "Roboto Placeholder", sans-serif',
                    fontSize: 20,
                    fontWeight: 500,
                    lineHeight: 1.4,
                    boxShadow: "0 10px 30px rgba(21,21,21,0.12)",
                }}
            />

            {hint && (
                <div style={{ ...label, bottom: hintBottom, left: "50%", transform: "translateX(-50%)", maxWidth: "90%" }}>
                    {dot}
                    {hint}
                    {dot}
                </div>
            )}
        </section>
    )
}

addPropertyControls(TwistBand, {
    background: { type: ControlType.Color, title: "Background", defaultValue: "#FFFFFF" },
    cardCount: { type: ControlType.Number, title: "Cards", defaultValue: 10, min: 6, max: 18, step: 1 },
    radius: { type: ControlType.Number, title: "Radius", defaultValue: 4.2, min: 3, max: 6, step: 0.1 },
    tilt: { type: ControlType.Number, title: "Tilt", defaultValue: 20, min: 0, max: 45, unit: "°" },
    twist: { type: ControlType.Number, title: "Twist", defaultValue: 34, min: 0, max: 120, unit: "°" },
    autoSpeed: { type: ControlType.Number, title: "Auto Spin", defaultValue: 6, min: 0, max: 30, step: 1 },
    hint: { type: ControlType.String, title: "Drag to Spin", defaultValue: "Drag to spin" },
    hintBottom: { type: ControlType.Number, title: "Text Position", defaultValue: 60, min: 0, max: 400, step: 1, unit: "px", displayStepper: true, description: "Moves the “Drag to spin” text up or down (distance from the bottom)." },
    projectList: {
        type: ControlType.Slot,
        title: "CMS Projects",
        maxCount: 1,
        description: "Connect a Collection List of projects (sorted newest first). Each item needs a link to the project, its cover image and its title.",
    },
    pillColor: { type: ControlType.Color, title: "Title Pill", defaultValue: "#FFFFFF" },
    pillTextColor: { type: ControlType.Color, title: "Title Text", defaultValue: "#151515" },
    borderWidth: { type: ControlType.Number, title: "Card Border", defaultValue: 0, min: 0, max: 12, step: 0.5, unit: "px", description: "Border around each card (0 = none)." },
    borderColor: { type: ControlType.Color, title: "Border Color", defaultValue: "#FFFFFF", hidden: (p) => !p.borderWidth },
    labelColor: { type: ControlType.Color, title: "Label Color", defaultValue: "#151515" },
    intro: { type: ControlType.Boolean, title: "Intro Loader", defaultValue: false, description: "First visit of a session: the band starts small with colour cards, then grows into the hero." },
    introOncePerSession: { type: ControlType.Boolean, title: "Once per Visit", defaultValue: true, description: "On: plays once per browser session. Off: plays again on every reload of this page. It never plays when visitors navigate here from another page.", hidden: (p) => !p.intro },
    introDuration: { type: ControlType.Number, title: "Intro Time", defaultValue: 2.2, min: 0.8, max: 5, step: 0.1, unit: "s", hidden: (p) => !p.intro },
    brand: { type: ControlType.String, title: "Intro Brand", defaultValue: "Agencie", hidden: (p) => !p.intro },
    brandAccent: { type: ControlType.String, title: "Brand Accent", defaultValue: "x", hidden: (p) => !p.intro },
    accentColor: { type: ControlType.Color, title: "Intro Accent", defaultValue: "#0A58D0", hidden: (p) => !p.intro },
    pattern: { type: ControlType.Boolean, title: "Dot Pattern", defaultValue: true },
    patternOpacity: { type: ControlType.Number, title: "Dot Opacity", defaultValue: 0.14, min: 0, max: 1, step: 0.01, hidden: (p) => !p.pattern },
})
