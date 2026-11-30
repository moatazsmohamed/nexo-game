import * as THREE from 'three'

/** Both optional stations occupy this quiet, collision-free site east of spawn. */
export const THEME_STAND_SITE = { x: 5.3, z: 8.1 } as const

/** Fixed palette and solid silhouettes stay readable without outlines, bloom or motion. */
export class ThemeStands {
  readonly story = new THREE.Group()
  readonly paper = new THREE.Group()
  private readonly storyWaiting = new THREE.Group()
  private readonly storyDone = new THREE.Group()
  private readonly paperWaiting = new THREE.Group()
  private readonly paperDone = new THREE.Group()
  private readonly box = new THREE.BoxGeometry(1, 1, 1)
  private readonly wood = new THREE.MeshStandardMaterial({ color: '#79503b', roughness: 1, flatShading: true })
  private readonly cream = new THREE.MeshStandardMaterial({ color: '#fff1cd', roughness: 1, flatShading: true })
  private readonly ink = new THREE.MeshStandardMaterial({ color: '#3e493d', roughness: 1, flatShading: true })
  private readonly red = new THREE.MeshStandardMaterial({ color: '#b7493f', roughness: 1, flatShading: true })
  private readonly teal = new THREE.MeshStandardMaterial({ color: '#286c69', roughness: 1, flatShading: true })
  private readonly warm = new THREE.MeshBasicMaterial({ color: '#ffd184', fog: false, toneMapped: false })

  constructor() {
    this.story.name = 'story-lantern-stand'
    this.paper.name = 'paper-post-stand'
    this.story.userData.stationKind = 'storybook'
    this.paper.userData.stationKind = 'paperpost'
    this.story.visible = true // The world starts in Story.
    this.paper.visible = false
    this.buildStory()
    this.buildPaper()
    this.setCompleted(false, false)
  }

  private part(root: THREE.Object3D, name: string, material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number): THREE.Mesh {
    const mesh = new THREE.Mesh(this.box, material)
    mesh.name = name
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  }

  private triangle(root: THREE.Object3D, name: string, material: THREE.Material, points: number[]): THREE.Mesh {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, material)
    mesh.name = name
    root.add(mesh)
    return mesh
  }

  private buildStory(): void {
    this.part(this.story, 'story-carved-foot', this.wood, 0, 0.1, 0, 1.8, 0.2, 1.1)
    for (const x of [-0.64, 0.64]) this.part(this.story, 'story-trestle-leg', this.wood, x, 0.72, 0, 0.18, 1.3, 0.65)
    this.part(this.story, 'story-reading-table', this.wood, 0, 1.35, 0, 2, 0.18, 1.05)
    const book = new THREE.Group()
    book.name = 'story-open-book'
    book.position.set(-0.4, 1.51, 0.12)
    book.rotation.x = 0.18
    for (const side of [-1, 1]) {
      const page = new THREE.Group()
      page.position.x = side * 0.3
      page.rotation.z = side * 0.13
      this.part(page, 'story-book-cover', this.red, 0, 0, 0, 0.65, 0.07, 0.77)
      this.part(page, 'story-book-page', this.cream, 0, 0.065, 0, 0.58, 0.06, 0.7)
      for (let row = 0; row < 3; row += 1) this.part(page, 'story-page-line', this.wood, 0, 0.1, -0.18 + row * 0.15, 0.39, 0.012, 0.022)
      book.add(page)
    }
    this.story.add(book)
    const lantern = new THREE.Group()
    lantern.name = 'story-warm-lantern'
    lantern.position.set(0.65, 1.46, -0.08)
    this.part(lantern, 'story-lantern-base', this.ink, 0, 0.04, 0, 0.52, 0.08, 0.5)
    this.part(lantern, 'story-lantern-warm-pane', this.warm, 0, 0.36, 0, 0.35, 0.52, 0.34)
    for (const x of [-0.22, 0.22]) for (const z of [-0.2, 0.2]) this.part(lantern, 'story-lantern-frame', this.ink, x, 0.36, z, 0.055, 0.64, 0.055)
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.28, 4), this.ink)
    roof.position.y = 0.78
    roof.rotation.y = Math.PI / 4
    lantern.add(roof)
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 4, 12), this.ink)
    handle.position.y = 1.01
    lantern.add(handle)
    this.story.add(lantern)
    this.storyWaiting.name = 'story-marker-unlit-disc'
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.07, 12), this.ink)
    disc.rotation.x = Math.PI / 2
    this.storyWaiting.add(disc)
    this.storyDone.name = 'story-marker-lit-star'
    const shape = new THREE.Shape()
    for (let i = 0; i < 10; i += 1) {
      const a = Math.PI / 2 + i * Math.PI / 5
      const r = i % 2 ? 0.15 : 0.34
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    shape.closePath()
    this.storyDone.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false }), this.warm))
    for (const marker of [this.storyWaiting, this.storyDone]) { marker.position.set(0.65, 2.82, 0.13); this.story.add(marker) }
  }

  private envelope(root: THREE.Object3D, name: string): void {
    this.part(root, name, this.cream, 0, 0, 0, 0.82, 0.52, 0.07)
    // Contrasting folded flap, with a perforated lower edge rather than a flat painted icon.
    this.triangle(root, `${name}-fold`, this.teal, [-0.4, 0.25, 0.041, 0, -0.03, 0.041, 0.4, 0.25, 0.041])
    for (let i = 0; i < 5; i += 1) this.part(root, `${name}-perforation`, this.ink, -0.29 + i * 0.145, -0.2, 0.043, 0.055, 0.022, 0.014)
  }

  private buildPaper(): void {
    this.part(this.paper, 'paper-folded-foot', this.cream, 0, 0.08, 0, 1.45, 0.16, 0.95)
    this.part(this.paper, 'paper-post-column', this.wood, 0, 0.77, 0, 0.26, 1.42, 0.3)
    this.part(this.paper, 'paper-keyed-mailbox', this.teal, 0, 1.75, 0, 1.3, 0.84, 0.85)
    const roof = this.part(this.paper, 'paper-folded-mailbox-roof', this.cream, 0, 2.22, 0, 1.45, 0.16, 1)
    roof.rotation.z = -0.08
    this.part(this.paper, 'paper-mail-slot', this.ink, 0, 2.02, 0.433, 0.83, 0.065, 0.03)
    const keyhole = new THREE.Mesh(new THREE.CircleGeometry(0.075, 10), this.ink)
    keyhole.name = 'paper-keyhole'
    keyhole.position.set(0, 1.57, 0.434)
    this.paper.add(keyhole)
    this.part(this.paper, 'paper-keyhole-stem', this.ink, 0, 1.48, 0.439, 0.07, 0.12, 0.02)
    const letter = new THREE.Group()
    letter.position.set(0, 1.83, 0.49)
    this.envelope(letter, 'paper-origami-envelope')
    this.paper.add(letter)
    this.part(this.paper, 'paper-flag-mast', this.wood, 0.81, 2.02, 0, 0.07, 1.66, 0.07)
    this.paperWaiting.name = 'paper-marker-lowered-pennant'
    this.triangle(this.paperWaiting, 'paper-blank-pennant', this.red, [0, 0.21, 0, 0, -0.21, 0, 0.38, 0, 0])
    this.paperWaiting.position.set(0.83, 1.55, 0.07)
    this.paperDone.name = 'paper-marker-posted-envelope-flag'
    this.envelope(this.paperDone, 'paper-posted-envelope')
    this.paperDone.position.set(1.19, 2.63, 0.07)
    this.paper.add(this.paperWaiting, this.paperDone)
  }

  /** Swap fixed before/after shapes: no allocation, flashing, dynamic light or animation. */
  setCompleted(storyDone: boolean, paperDone: boolean): void {
    const story = storyDone === true
    const paper = paperDone === true
    this.story.userData.completed = story
    this.paper.userData.completed = paper
    this.storyWaiting.visible = !story
    this.storyDone.visible = story
    this.paperWaiting.visible = !paper
    this.paperDone.visible = paper
  }
}
