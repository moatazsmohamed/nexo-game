import * as THREE from 'three'
import type { Physics } from '../engine/physics'
import type { DistrictProgress, DistrictStop } from './district'
import type { Theme } from './themes'

/** Local +X is east, -Z north. One continuous floor, x=151..209, z=-28..28, top y=0. */
export const DISTRICT_SITE = { x: 180, z: 0, width: 58, depth: 56, top: 0 } as const
/** All logical interactions stand on open pavement, at least 10m from one another. */
export const DISTRICT_LAYOUT: Record<DistrictStop, readonly [number, number]> = {
  notice: [-20, 3], timetable: [-10, 3], conductor: [0, 3], sign: [10, 3],
  workshop: [-18, -8], library: [0, -8], crossing: [18, -8],
  studio: [-18, -20], garden: [0, -20], clinic: [18, -20],
  club: [-16, 20], keyshop: [16, 20],
}

type PaintRole = 'floor' | 'wall' | 'trim' | 'ink' | 'accent' | 'paper' | 'water' | 'skin' | 'mustard' | 'navy' | 'leaf'
type DistrictStation = { stop: DistrictStop; pos: THREE.Vector3; mesh: THREE.Group }
const PALETTES = {
  story: ['#dfc194', '#f4ddae', '#b76345', '#493652', '#2caeac', '#fff4dc', '#69ced8'],
  paper: ['#e6c996', '#f4e3b9', '#c44c3f', '#62422c', '#16888b', '#fff9e9', '#5ab9c4'],
  neon: ['#222840', '#303557', '#f7b65d', '#101529', '#54eff4', '#c1d6ff', '#237ba8'],
} as const

/** A separate, fenced, connected neighbourhood. No classic geometry or materials are modified. */
export class DistrictWorld {
  readonly root = new THREE.Group()
  readonly spawn = new THREE.Vector3(DISTRICT_SITE.x - 23, 1.2, 12)
  readonly stations: DistrictStation[] = []
  private readonly materials = new Map<PaintRole, THREE.MeshStandardMaterial>()
  private readonly boxGeometry = new THREE.BoxGeometry(1, 1, 1)
  private readonly staticBoxes = new Map<PaintRole, THREE.Matrix4[]>()
  private readonly indicators = new Map<DistrictStop, THREE.Mesh>()
  private readonly riders: THREE.Group[] = []
  private readonly bridgeWings: THREE.Mesh[] = []
  private readonly books: THREE.Group[] = []
  private readonly tram = new THREE.Group()
  private readonly signArrow = new THREE.Group()
  private readonly themeArt = new Map<Theme['id'], THREE.Group>()
  private progress: DistrictProgress | undefined
  private active = false
  private celebration = 0
  private boardingTime = -1

  constructor(private readonly physics: Physics) {
    this.root.name = 'nexo-district'
    this.root.position.set(DISTRICT_SITE.x, 0, DISTRICT_SITE.z)
    this.root.visible = false
    this.buildGround()
    this.buildStreets()
    for (const [stop, [x, z]] of Object.entries(DISTRICT_LAYOUT) as [DistrictStop, readonly [number, number]][]) {
      const station = new THREE.Group()
      station.name = `district-stop-${stop}`
      station.position.set(x, 0, z)
      station.visible = false
      station.userData.stop = stop
      station.userData.entrance = true
      this.root.add(station)
      this.stations.push({ stop, pos: new THREE.Vector3(DISTRICT_SITE.x + x, 1, z), mesh: station })
      // Indicator and floor medallion are alongside, never on the standing point.
      this.shape(station, new THREE.CylinderGeometry(0.85, 0.85, 0.035, 12), 'accent', -1.8, 0.03, 0).name = `district-marker-${stop}`
      const lamp = this.shape(station, new THREE.SphereGeometry(0.18, 8, 6), 'paper', -1.8, 1.6, 0)
      lamp.name = `district-completion-${stop}`
      this.indicators.set(stop, lamp)
    }
    this.buildTramStops()
    this.buildVenues()
    this.buildThemeArt()
    this.flushBoxes()
    this.applyTheme({ id: 'story' } as Theme)
    this.root.updateMatrixWorld(true)
  }

  setActive(active: boolean): void {
    if (active === this.active) return
    this.active = active
    this.root.visible = active
    for (const station of this.stations) station.mesh.visible = active
    // Leaving/switching a mode settles transitions so saved completion returns immediately.
    if (!active && this.boardingTime >= 0) this.finishBoarding()
  }

  applyTheme(theme: Theme): void {
    const roles: PaintRole[] = ['floor', 'wall', 'trim', 'ink', 'accent', 'paper', 'water']
    PALETTES[theme.id].forEach((color, index) => {
      const mat = this.material(roles[index])
      mat.color.set(color)
      const glow = theme.id === 'neon' && (roles[index] === 'accent' || roles[index] === 'trim')
      mat.emissive.set(glow ? color : '#000000')
      mat.emissiveIntensity = glow ? 0.7 : 0
      mat.roughness = theme.id === 'paper' ? 1 : 0.85
    })
    for (const [id, art] of this.themeArt) art.visible = id === theme.id
    this.root.userData.theme = theme.id
  }

  /** Saved state is projected instantly; completed stops remain discoverable and walkable. */
  setProgress(state: DistrictProgress): void {
    const changed = this.progress && Object.keys(state).some(key => state[key as keyof DistrictProgress] !== this.progress![key as keyof DistrictProgress])
    const startBoarding = this.active && this.progress?.tram === false && state.tram
    this.progress = { ...state }
    for (const [stop, indicator] of this.indicators) {
      const done = ['notice', 'timetable', 'conductor'].includes(stop)
        ? state.clues >= ({ notice: 1, timetable: 2, conductor: 3 }[stop as 'notice' | 'timetable' | 'conductor'])
        : stop === 'sign' ? state.tram : Boolean(state[stop as keyof DistrictProgress])
      indicator.material = this.material(done ? 'accent' : 'paper')
      indicator.scale.setScalar(done ? 1.45 : 1)
      indicator.userData.completed = done
    }
    this.signArrow.rotation.z = state.tram ? 0 : Math.PI / 2
    this.signArrow.userData.repaired = state.tram
    this.tram.userData.boarding = state.tram
    if (startBoarding) {
      this.boardingTime = 0
      this.riders.forEach(rider => { rider.userData.boarding = true; rider.userData.boarded = false })
    } else if (!state.tram) {
      this.boardingTime = -1
      this.riders.forEach((rider, index) => {
        rider.position.set(-6 + index * 1.5, 0, 6.5)
        rider.rotation.y = 0
        rider.userData.boarding = false
        rider.userData.boarded = false
      })
    } else if (this.boardingTime < 0) this.finishBoarding()
    this.bridgeWings.forEach((wing, i) => { wing.rotation.z = state.crossing ? 0 : (i ? -1 : 1) * 0.6 })
    this.books.forEach((book, i) => {
      book.rotation.y = state.library ? (i ? -1 : 1) * 0.45 : 0
      book.userData.portalOpen = state.library
    })
    this.celebration = changed && this.active ? 0.8 : 0
  }

  /** Only finite completion flourishes; idle and hidden districts do no per-frame scene work. */
  animate(dt: number, reducedMotion: boolean): void {
    if (!this.active || !this.progress || (this.celebration <= 0 && this.boardingTime < 0)) return
    const step = Math.max(0, Number.isFinite(dt) ? dt : 0)
    if (this.boardingTime >= 0) {
      if (reducedMotion) this.finishBoarding()
      else {
        this.boardingTime += step
        this.riders.forEach((rider, index) => {
          const t = THREE.MathUtils.clamp((this.boardingTime - index * 0.5) / 2.4, 0, 1)
          // Three grounded legs: advance in queue, approach the open door, step into the carriage.
          if (t < 0.35) {
            const leg = t / 0.35
            rider.position.set(THREE.MathUtils.lerp(-6 + index * 1.5, -2.8, leg), 0, THREE.MathUtils.lerp(6.5, 7.5, leg))
          } else if (t < 0.7) {
            const leg = (t - 0.35) / 0.35
            rider.position.set(-2.8, leg * 0.3, THREE.MathUtils.lerp(7.5, 8.8, leg))
          } else {
            const leg = (t - 0.7) / 0.3
            rider.position.set(THREE.MathUtils.lerp(-2.8, -0.9 + index * 1.25, leg), THREE.MathUtils.lerp(0.3, 0.65, leg), THREE.MathUtils.lerp(8.8, 9.9, leg))
          }
          rider.rotation.y = t >= 0.7 ? Math.PI / 2 : 0
          rider.userData.boarding = t < 1
          rider.userData.boarded = t === 1
        })
        if (this.boardingTime >= 3.4) this.finishBoarding()
      }
    }
    if (this.celebration <= 0) return
    this.celebration = reducedMotion ? 0 : Math.max(0, this.celebration - step)
    const flourish = reducedMotion ? 0 : Math.sin(this.celebration / 0.8 * Math.PI) * 0.12
    this.bridgeWings.forEach((wing, i) => { wing.rotation.z = (this.progress!.crossing ? 0 : (i ? -1 : 1) * 0.6) + (i ? -flourish : flourish) })
    this.books.forEach(book => { book.position.y = flourish })
  }

  private finishBoarding(): void {
    this.boardingTime = -1
    this.riders.forEach((rider, index) => {
      rider.position.set(-0.9 + index * 1.25, 0.65, 9.9)
      rider.rotation.y = Math.PI / 2
      rider.userData.boarding = false
      rider.userData.boarded = true
    })
  }

  private material(role: PaintRole): THREE.MeshStandardMaterial {
    let mat = this.materials.get(role)
    if (!mat) {
      const fixed = { skin: '#bd815a', mustard: '#d8a52d', navy: '#243758', leaf: '#53916b' }
      mat = new THREE.MeshStandardMaterial({ color: role in fixed ? fixed[role as keyof typeof fixed] : '#ffffff', flatShading: true, roughness: 0.85 })
      this.materials.set(role, mat)
    }
    return mat
  }

  private shape(parent: THREE.Object3D, geometry: THREE.BufferGeometry, role: PaintRole, x: number, y: number, z: number): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, this.material(role))
    mesh.position.set(x, y, z)
    mesh.castShadow = false
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  private box(parent: THREE.Object3D, role: PaintRole, x: number, y: number, z: number, w: number, h: number, d: number): THREE.Mesh {
    const mesh = this.shape(parent, this.boxGeometry, role, x, y, z)
    mesh.scale.set(w, h, d)
    return mesh
  }

  private staticBox(role: PaintRole, x: number, y: number, z: number, w: number, h: number, d: number, solid = false): void {
    const list = this.staticBoxes.get(role) ?? []
    list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(w, h, d)))
    this.staticBoxes.set(role, list)
    if (solid) this.physics.addStaticBox(new THREE.Vector3(DISTRICT_SITE.x + x, y, z), new THREE.Vector3(w, h, d))
  }

  private flushBoxes(): void {
    for (const [role, matrices] of this.staticBoxes) {
      const batch = new THREE.InstancedMesh(this.boxGeometry, this.material(role), matrices.length)
      batch.name = `district-architecture-${role}`
      matrices.forEach((matrix, index) => batch.setMatrixAt(index, matrix))
      batch.receiveShadow = true
      batch.computeBoundingSphere()
      this.root.add(batch)
    }
  }

  private buildGround(): void {
    this.staticBox('floor', 0, -0.4, 0, DISTRICT_SITE.width, 0.8, DISTRICT_SITE.depth, true)
    this.root.userData.bounds = { minX: 151, maxX: 209, minZ: -28, maxZ: 28, floorY: 0 }
    // Low parapet plus a continuous 3m safety barrier: jumping cannot leave the district.
    for (const x of [-28.7, 28.7]) {
      this.staticBox('wall', x, 0.5, 0, 0.6, 1, 56)
      this.staticBox('trim', x, 1.5, 0, 0.12, 0.14, 56)
      this.physics.addStaticBox(new THREE.Vector3(180 + x, 1.5, 0), new THREE.Vector3(0.6, 3, 56))
    }
    for (const z of [-27.7, 27.7]) {
      this.staticBox('wall', 0, 0.5, z, 58, 1, 0.6)
      this.staticBox('trim', 0, 1.5, z, 58, 0.14, 0.12)
      this.physics.addStaticBox(new THREE.Vector3(180, 1.5, z), new THREE.Vector3(58, 3, 0.6))
    }
    for (const x of [-28.7, 28.7]) for (let z = -26; z <= 26; z += 4) this.staticBox('trim', x, 1, z, 0.15, 2, 0.15)
    for (const z of [-27.7, 27.7]) for (let x = -26; x <= 26; x += 4) this.staticBox('trim', x, 1, z, 0.15, 2, 0.15)
  }

  private buildStreets(): void {
    // Broad east-west tram street; cross alleys connect all three rows without any steps.
    this.staticBox('ink', 0, 0.012, 9.8, 55, 0.02, 6)
    for (const z of [8.7, 10.9]) this.staticBox('trim', 0, 0.035, z, 54, 0.035, 0.08)
    for (let x = -26; x <= 26; x += 1.6) this.staticBox('wall', x, 0.025, 9.8, 0.12, 0.025, 3.1)
    for (const x of [-26, -9, 9, 26]) this.staticBox('paper', x, 0.014, -7, 1.1, 0.025, 36)
    for (const z of [-17, -3, 16]) this.staticBox('paper', 0, 0.013, z, 54, 0.025, 0.6)
    // Street awnings have open sides and high clearance.
    for (const x of [-21, -11, -1, 9, 19]) {
      for (const sx of [-2.5, 2.5]) this.staticBox('trim', x + sx, 1.8, 5.4, 0.12, 3.6, 0.12)
      for (let i = 0; i < 6; i += 1) this.staticBox(i % 2 ? 'paper' : 'trim', x - 2.5 + i, 3.65, 5.4, 1, 0.12, 2.2)
    }
    // Egyptian palm silhouettes and geometric mashrabiya panels, not generic island trees.
    for (const [x, z] of [[-25, -15], [25, -15], [-25, 21], [25, 21]]) {
      this.staticBox('trim', x, 1.5, z, 0.28, 3, 0.28)
      for (let i = 0; i < 5; i += 1) {
        const frond = this.shape(this.root, new THREE.ConeGeometry(0.45, 2.7, 3), 'leaf', x, 3.6, z)
        frond.rotation.set(0.9, i * Math.PI * 2 / 5, 0.7)
      }
    }
  }

  private station(stop: DistrictStop): THREE.Group { return this.stations.find(station => station.stop === stop)!.mesh }

  private person(name: string, x: number, z: number, coat: PaintRole, cap: PaintRole, parent: THREE.Object3D = this.root): THREE.Group {
    const person = new THREE.Group()
    person.name = `district-${name}`
    person.position.set(x, 0, z)
    person.userData.character = name
    this.box(person, coat, 0, 0.85, 0, 0.5, 0.7, 0.34)
    this.shape(person, new THREE.SphereGeometry(0.25, 10, 8), 'skin', 0, 1.45, 0)
    for (const side of [-1, 1]) {
      this.box(person, 'ink', side * 0.14, 0.28, 0, 0.16, 0.56, 0.2)
      const arm = this.box(person, coat, side * 0.35, 0.9, 0, 0.13, 0.6, 0.16)
      arm.rotation.z = side * 0.12
      this.shape(person, new THREE.SphereGeometry(0.035, 6, 4), 'ink', side * 0.09, 1.47, 0.225)
    }
    this.shape(person, new THREE.CylinderGeometry(0.27, 0.27, 0.14, 10), cap, 0, 1.68, 0)
    this.box(person, cap, 0, 1.63, 0.23, 0.34, 0.06, 0.23).name = `${name}-cap`
    parent.add(person)
    return person
  }

  private board(parent: THREE.Group, name: string, x = 1.3): THREE.Group {
    const board = new THREE.Group()
    board.name = name
    board.position.set(x, 0, -0.6)
    this.box(board, 'trim', 0, 1, 0, 0.14, 2, 0.14)
    this.box(board, 'wall', 0, 1.8, 0, 1.8, 1.25, 0.14)
    for (let i = 0; i < 3; i += 1) this.box(board, i === 0 ? 'accent' : 'ink', -0.1, 2.12 - i * 0.27, 0.085, 1.2 - i * 0.15, 0.08, 0.04)
    parent.add(board)
    return board
  }

  private buildTramStops(): void {
    this.board(this.station('notice'), 'district-notice-board')
    this.person('younes', -0.7, -0.65, 'accent', 'mustard', this.station('notice'))
    this.board(this.station('timetable'), 'district-timetable-board')
    const clock = this.shape(this.station('timetable'), new THREE.CylinderGeometry(0.4, 0.4, 0.1, 16), 'paper', -0.8, 2, -0.6)
    clock.rotation.x = Math.PI / 2
    this.box(this.station('timetable'), 'ink', -0.8, 2.1, -0.51, 0.05, 0.25, 0.04)
    this.person('station-master', 1, -0.6, 'navy', 'navy', this.station('conductor'))
    this.box(this.station('conductor'), 'mustard', 1, 1.75, -0.35, 0.22, 0.06, 0.06)
    this.board(this.station('conductor'), 'district-ticket-desk', -1)
    const sign = this.station('sign')
    this.box(sign, 'trim', 1, 1.3, -0.6, 0.18, 2.6, 0.18)
    this.signArrow.position.set(1, 2.6, -0.6)
    this.signArrow.name = 'district-repairable-sign'
    this.box(this.signArrow, 'accent', 0, 0, 0, 1.2, 0.2, 0.16)
    const tip = this.shape(this.signArrow, new THREE.ConeGeometry(0.34, 0.6, 3), 'accent', 0.85, 0, 0)
    tip.rotation.z = -Math.PI / 2
    sign.add(this.signArrow)
    this.signArrow.rotation.z = Math.PI / 2
    this.tram.name = 'district-tram'
    this.tram.position.set(0, 0, 0)
    this.tram.userData.decorative = true
    this.box(this.tram, 'trim', 1, 0.7, 9.8, 11, 0.5, 2.8)
    this.box(this.tram, 'accent', 1, 2.8, 9.8, 11.5, 0.3, 3.2)
    for (const x of [-4, -1.5, 1, 3.5, 6]) {
      this.box(this.tram, 'trim', x, 1.8, 10.95, 0.12, 2, 0.12)
      this.box(this.tram, 'trim', x, 1.8, 8.65, 0.12, 2, 0.12)
      for (const z of [8.65, 10.95]) {
        const wheel = this.shape(this.tram, new THREE.CylinderGeometry(0.4, 0.4, 0.15, 10), 'ink', x, 0.4, z)
        wheel.rotation.x = Math.PI / 2
      }
    }
    for (const x of [-4.1, 6.1]) this.box(this.tram, 'wall', x, 1.7, 9.8, 0.25, 2, 2.8)
    this.root.add(this.tram)
    for (let i = 0; i < 3; i += 1) this.riders.push(this.person(`waiting-rider-${i + 1}`, -6 + i * 1.5, 6.5, i === 1 ? 'trim' : 'accent', i === 2 ? 'mustard' : 'paper'))
  }

  /** Open front, 3m-wide door, level interior and collision-matched walls; entrance faces the street. */
  private storefront(stop: DistrictStop, x: number, z: number, south = false): THREE.Group {
    const facing = south ? -1 : 1
    this.staticBox('wall', x, 2.1, z - facing * 3, 8, 4.2, 0.3, true)
    for (const side of [-1, 1]) {
      this.staticBox('wall', x + side * 3.85, 2.1, z, 0.3, 4.2, 6, true)
      this.staticBox('wall', x + side * 2.75, 1.7, z + facing * 3, 2.5, 3.4, 0.3, true)
      this.staticBox('trim', x + side * 1.55, 1.7, z + facing * 3.2, 0.18, 3.4, 0.22)
      // Mashrabiya lattice, bold enough for the low-quality preset.
      for (let i = 0; i < 3; i += 1) this.staticBox('trim', x + side * 2.75 + (i - 1) * 0.55, 2, z + facing * 3.17, 0.07, 1.6, 0.08)
      for (let i = 0; i < 3; i += 1) this.staticBox('trim', x + side * 2.75, 1.5 + i * 0.5, z + facing * 3.17, 1.7, 0.08, 0.08)
    }
    this.staticBox('trim', x, 3.6, z + facing * 3.1, 8.3, 0.4, 0.6)
    this.staticBox('paper', x, 4.35, z, 8.5, 0.3, 6.5)
    const station = this.station(stop)
    station.userData.facade = { x, z, entranceWidth: 3, facing: south ? 'north' : 'south' }
    const landmark = new THREE.Group()
    landmark.name = `district-${stop}-silhouette`
    landmark.position.set(x, 4.8, z + facing * 2.2)
    this.root.add(landmark)
    return landmark
  }

  private buildVenues(): void {
    const workshop = this.storefront('workshop', -18, -12)
    // Giant folded paper bird, cutting table, and Farida's teal apron.
    for (const side of [-1, 1]) {
      const wing = this.shape(workshop, new THREE.ConeGeometry(1.2, 2.2, 3), 'paper', side * 0.8, 0, 0)
      wing.rotation.z = side * 1.1
    }
    this.person('farida', 1, -1.2, 'accent', 'trim', this.station('workshop'))
    this.box(this.station('workshop'), 'trim', -1, 0.8, -1.6, 1.8, 0.15, 1.2)
    this.box(this.station('workshop'), 'paper', -1, 0.91, -1.6, 0.7, 0.05, 0.7).rotation.y = 0.6

    const library = this.storefront('library', 0, -12)
    this.openBook(library, 0, 0, 1.1)
    const owl = new THREE.Group()
    owl.name = 'district-rafeeq-owl'
    owl.position.set(1.4, 1.6, -1)
    this.shape(owl, new THREE.SphereGeometry(0.45, 10, 8), 'trim', 0, 0, 0)
    for (const side of [-1, 1]) {
      this.shape(owl, new THREE.SphereGeometry(0.18, 8, 6), 'paper', side * 0.2, 0.15, 0.35)
      this.shape(owl, new THREE.SphereGeometry(0.09, 8, 6), 'ink', side * 0.2, 0.15, 0.49)
      const wing = this.shape(owl, new THREE.ConeGeometry(0.22, 0.7, 3), 'trim', side * 0.5, 0, 0)
      wing.rotation.z = side * 0.5
    }
    this.shape(owl, new THREE.ConeGeometry(0.12, 0.24, 4), 'mustard', 0, -0.04, 0.48).rotation.x = Math.PI / 2
    this.station('library').add(owl)
    for (let i = 0; i < 2; i += 1) {
      const book = new THREE.Group()
      book.name = `district-portal-book-${i + 1}`
      book.position.set(i ? 2 : -2, 0, -3)
      this.openBook(book, 0, 1.2, 0.75)
      this.station('library').add(book)
      this.books.push(book)
    }

    // Crossing has a sheltered gate and a safe canal over the SAME continuous collider floor.
    const crossing = this.storefront('crossing', 18, -12)
    this.shape(crossing, new THREE.TorusGeometry(0.8, 0.14, 6, 16), 'accent', 0, 0.2, 0)
    this.staticBox('water', 18, 0.025, -2, 8, 0.035, 3.8)
    this.staticBox('paper', 18, 0.09, -2, 3.5, 0.12, 4.6)
    this.physics.addStaticBox(new THREE.Vector3(198, 0.04, -2), new THREE.Vector3(3.5, 0.08, 4.6))
    const bridge = new THREE.Group()
    bridge.name = 'district-origami-bridge'
    bridge.position.set(18, 0.18, -2)
    for (const side of [-1, 1]) {
      const wing = this.box(bridge, 'paper', side * 2.3, 0, 0, 1.1, 0.08, 4.6)
      wing.rotation.z = -side * 0.6
      wing.userData.movableFold = true
      this.bridgeWings.push(wing)
      this.staticBox('trim', 18 + side * 1.65, 0.65, -2, 0.09, 0.1, 4.6)
    }
    this.root.add(bridge)

    const studio = this.storefront('studio', -18, -24)
    this.box(studio, 'ink', 0, 0, 0, 2.2, 1.4, 0.5)
    this.shape(studio, new THREE.TorusGeometry(0.5, 0.15, 8, 16), 'accent', 0, 0, 0.35)
    this.box(studio, 'trim', -0.7, 0.9, 0, 0.65, 0.35, 0.4)
    const frame = this.station('studio')
    for (const x of [-1.6, 1.6]) this.box(frame, 'trim', x, 1.2, -1.5, 0.14, 2.4, 0.14)
    this.box(frame, 'trim', 0, 2.4, -1.5, 3.3, 0.14, 0.14)
    this.person('salma', 2, -0.8, 'trim', 'paper', frame)

    // Garden is an open rest courtyard with shade, a large clock and benches off the approach.
    const garden = this.station('garden')
    const shade = new THREE.Group()
    shade.name = 'district-garden-silhouette'
    shade.position.set(0, 0, -24)
    this.shape(shade, new THREE.ConeGeometry(4, 1.3, 8), 'leaf', 0, 4, 0)
    this.box(shade, 'trim', 0, 1.7, 0, 0.2, 3.4, 0.2)
    const gardenClock = this.shape(shade, new THREE.CylinderGeometry(0.8, 0.8, 0.15, 16), 'paper', 0, 3, 2)
    gardenClock.rotation.x = Math.PI / 2
    this.box(shade, 'ink', 0, 3.2, 2.1, 0.08, 0.5, 0.04)
    this.box(shade, 'ink', 0.2, 3, 2.1, 0.45, 0.08, 0.04)
    for (const x of [-2.4, 2.4]) {
      this.box(shade, 'trim', x, 0.5, 0, 1.8, 0.2, 1)
      this.shape(shade, new THREE.IcosahedronGeometry(0.7, 0), 'leaf', x, 1, -1.4)
    }
    this.root.add(shade)
    garden.userData.facade = { facing: 'south', entranceWidth: 4 }

    const clinic = this.storefront('clinic', 18, -24)
    this.shape(clinic, new THREE.CylinderGeometry(0.95, 0.95, 0.22, 5), 'accent', 0, 0.2, 0).rotation.x = Math.PI / 2
    this.box(clinic, 'paper', 0, 0.2, 0.16, 0.25, 1.1, 0.06)
    this.box(clinic, 'paper', 0, 0.2, 0.16, 1.1, 0.25, 0.06)
    for (let i = 0; i < 3; i += 1) this.box(this.station('clinic'), i === 1 ? 'accent' : 'trim', -1 + i * 0.65, 1.2, -1.6, 0.45, 0.7, 0.12)

    const club = this.storefront('club', -16, 24, true)
    this.shape(club, new THREE.IcosahedronGeometry(0.85, 1), 'paper', 0, 0.1, 0)
    for (const side of [-1, 1]) this.shape(club, new THREE.TorusGeometry(0.8, 0.1, 6, 16), 'trim', side * 1.5, 0.4, 0)
    const ball = this.shape(this.station('club'), new THREE.IcosahedronGeometry(0.42, 1), 'paper', 1.4, 0.45, 1.6)
    ball.name = 'district-community-ball'

    const keys = this.storefront('keyshop', 16, 24, true)
    this.shape(keys, new THREE.TorusGeometry(0.6, 0.18, 8, 16), 'mustard', -0.5, 0.3, 0)
    this.box(keys, 'mustard', 0.5, 0.3, 0, 1.5, 0.25, 0.2)
    this.box(keys, 'mustard', 0.9, 0, 0, 0.25, 0.6, 0.2)
    this.box(keys, 'mustard', 1.3, 0, 0, 0.25, 0.6, 0.2)
  }

  private openBook(parent: THREE.Object3D, x: number, y: number, scale: number): void {
    for (const side of [-1, 1]) {
      const page = this.box(parent, 'paper', x + side * scale * 0.55, y, 0, scale, scale * 1.45, 0.12)
      page.rotation.y = side * 0.3
      for (let i = 0; i < 3; i += 1) this.box(page, 'accent', 0, 0.25 - i * 0.25, 0.6, 0.7, 0.06, 0.08)
    }
  }

  private buildThemeArt(): void {
    for (const id of ['story', 'paper', 'neon'] as const) {
      const art = new THREE.Group()
      art.name = `district-art-${id}`
      this.themeArt.set(id, art)
      this.root.add(art)
    }
    // Story portals: monumental open books beside the library, not palette-only changes.
    this.openBook(this.themeArt.get('story')!, -5.5, 2, 1.2)
    this.themeArt.get('story')!.children.forEach(page => { page.position.z = -12 })
    // Paper workshop: folded sail silhouettes along the courtyard's outer wall.
    for (let i = 0; i < 3; i += 1) {
      const fold = this.shape(this.themeArt.get('paper')!, new THREE.ConeGeometry(1.1, 2, 3), 'paper', -25, 1.8, -6 - i * 3)
      fold.rotation.set(0.2, i * 0.7, 0.6)
    }
    // Neon junction: three bold light frames and ground arrows, legible without postprocessing.
    const junction = this.themeArt.get('neon')!
    junction.name = 'district-art-neon'
    for (let i = 0; i < 3; i += 1) {
      const arch = new THREE.Group()
      arch.name = `district-neon-junction-${i + 1}`
      arch.position.set(18, 0, -2 + i * 2)
      for (const x of [-2.5, 2.5]) this.box(arch, 'accent', x, 2.3, 0, 0.16, 4.6, 0.16)
      this.box(arch, 'accent', 0, 4.6, 0, 5.2, 0.16, 0.16)
      junction.add(arch)
      for (const side of [-1, 1]) {
        const arrow = this.box(junction, 'accent', 18 + side * 0.25, 0.2, 0 + i * 1.2, 0.14, 0.025, 0.85)
        arrow.rotation.y = side * 0.6
      }
    }
  }
}
