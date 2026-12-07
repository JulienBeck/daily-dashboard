import type { Texture, Vector2 } from 'three'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

// Bloom without the extra trip through the scene buffer. UnrealBloomPass would
// add its glow back into the multisampled HDR buffer, which costs a full-size
// read and write of all four samples every frame; the output pass adds it
// instead, in the one full-screen pass that tone-maps for the screen anyway.
// Same sum, same picture.

const SOURCE = 'uniform sampler2D tDiffuse;'
const SAMPLE = 'gl_FragColor = texture2D( tDiffuse, vUv );'

export class GlowPass extends UnrealBloomPass {
  constructor(resolution: Vector2, strength: number, radius: number, threshold: number) {
    super(resolution, strength, radius, threshold)
    this.blendMaterial.visible = false
  }

  /** The finished glow at half resolution, ready to be added on top of the scene. */
  get glow(): Texture {
    return this.renderTargetsHorizontal[0]!.texture
  }
}

export class FinishPass extends OutputPass {
  constructor(glow: GlowPass) {
    super()
    const shader = this.material.fragmentShader
    if (!shader.includes(SOURCE) || !shader.includes(SAMPLE)) {
      // a three.js update changed the output shader: let the bloom blend as it used to
      glow.blendMaterial.visible = true
      return
    }
    this.uniforms.tGlow = { value: glow.glow }
    // the bloom blends premultiplied and additive (one, one): a plain sum of colour
    this.material.fragmentShader = shader
      .replace(SOURCE, `${SOURCE}\nuniform sampler2D tGlow;`)
      .replace(SAMPLE, `${SAMPLE}\ngl_FragColor.rgb += texture2D( tGlow, vUv ).rgb;`)
  }
}
