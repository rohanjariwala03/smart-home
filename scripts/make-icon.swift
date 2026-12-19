// Draws the Kestrel icon (a gold house with a glowing power symbol and two sparkles, on espresso brown)
// as vectors and writes every app image from it.
// usage, from the repo root: swift scripts/make-icon.swift [output folder, default assets/images]
import AppKit

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "assets/images"
let gold = NSColor(srgbRed: 0.96, green: 0.80, blue: 0.53, alpha: 1)
let goldDeep = NSColor(srgbRed: 0.91, green: 0.64, blue: 0.30, alpha: 1)
let lamp = NSColor(srgbRed: 1.0, green: 0.83, blue: 0.45, alpha: 1)

/// Espresso brown, dark at the bottom (or another pair of colours, top first).
func background(_ r: CGRect, _ top: [CGFloat] = [0.24, 0.15, 0.10], _ bottom: [CGFloat] = [0.09, 0.05, 0.03]) {
  NSGradient(starting: NSColor(srgbRed: top[0], green: top[1], blue: top[2], alpha: 1),
             ending: NSColor(srgbRed: bottom[0], green: bottom[1], blue: bottom[2], alpha: 1))!.draw(in: r, angle: -90)
}

/// The mark in a 1024 × 1024 box (y down), scaled into `r`. `solid` draws it in one colour (Android's monochrome icon).
func mark(in r: CGRect, solid: NSColor? = nil) {
  let ctx = NSGraphicsContext.current!.cgContext
  ctx.saveGState()
  ctx.translateBy(x: r.minX, y: r.maxY)
  ctx.scaleBy(x: r.width / 1024, y: -r.height / 1024)
  // A little smaller than the full box, centred on the drawing (it runs from y 120 to 830).
  ctx.translateBy(x: 512, y: 512)
  ctx.scaleBy(x: 0.86, y: 0.86)
  ctx.translateBy(x: -512, y: -475)
  ctx.setLineCap(.round)
  ctx.setLineJoin(.round)

  let house = CGMutablePath()
  house.move(to: CGPoint(x: 200, y: 486))  // left eave
  house.addLine(to: CGPoint(x: 512, y: 254))  // peak
  house.addLine(to: CGPoint(x: 824, y: 486))  // right eave
  house.move(to: CGPoint(x: 292, y: 418))
  house.addLine(to: CGPoint(x: 292, y: 800))
  house.addLine(to: CGPoint(x: 732, y: 800))
  house.addLine(to: CGPoint(x: 732, y: 418))
  // Chimney on the right slope.
  house.move(to: CGPoint(x: 668, y: 370))
  house.addLine(to: CGPoint(x: 668, y: 306))

  func stroke(_ path: CGPath, width: CGFloat) {
    ctx.saveGState()
    ctx.addPath(path)
    ctx.setLineWidth(width)
    if let solid {
      ctx.setStrokeColor(solid.cgColor)
      ctx.strokePath()
    } else {
      ctx.replacePathWithStrokedPath()
      ctx.clip()
      ctx.drawLinearGradient(CGGradient(colorsSpace: nil, colors: [gold.cgColor, goldDeep.cgColor] as CFArray, locations: nil)!,
                             start: CGPoint(x: 0, y: 250), end: CGPoint(x: 0, y: 820),
                             options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
    }
    ctx.restoreGState()
  }
  stroke(house, width: 58)

  /// Fills `path` in the lamp colour (or the solid colour), glowing.
  func glow(_ path: CGPath) {
    ctx.saveGState()
    if solid == nil { ctx.setShadow(offset: .zero, blur: 70, color: NSColor(srgbRed: 1, green: 0.72, blue: 0.3, alpha: 0.9).cgColor) }
    ctx.addPath(path)
    ctx.setFillColor((solid ?? lamp).cgColor)
    ctx.fillPath()
    ctx.restoreGState()
  }

  // Two sparkles above the roof, top right.
  func star(_ c: CGPoint, _ r: CGFloat) -> CGPath {
    let p = CGMutablePath(), k = r * 0.28
    p.move(to: CGPoint(x: c.x, y: c.y - r))
    p.addQuadCurve(to: CGPoint(x: c.x + r, y: c.y), control: CGPoint(x: c.x + k, y: c.y - k))
    p.addQuadCurve(to: CGPoint(x: c.x, y: c.y + r), control: CGPoint(x: c.x + k, y: c.y + k))
    p.addQuadCurve(to: CGPoint(x: c.x - r, y: c.y), control: CGPoint(x: c.x - k, y: c.y + k))
    p.addQuadCurve(to: CGPoint(x: c.x, y: c.y - r), control: CGPoint(x: c.x - k, y: c.y - k))
    return p
  }
  glow(star(CGPoint(x: 770, y: 190), 92))
  glow(star(CGPoint(x: 872, y: 300), 40))

  // The power symbol, glowing.
  let ring = CGMutablePath()
  // Centred in the house's inside, roof included (y 290 to 771).
  ring.addArc(center: CGPoint(x: 512, y: 580), radius: 78, startAngle: -.pi * 0.32, endAngle: -.pi * 0.68, clockwise: false)
  ring.move(to: CGPoint(x: 512, y: 486)); ring.addLine(to: CGPoint(x: 512, y: 574))
  ctx.saveGState()
  if solid == nil { ctx.setShadow(offset: .zero, blur: 70, color: NSColor(srgbRed: 1, green: 0.72, blue: 0.3, alpha: 0.9).cgColor) }
  ctx.addPath(ring); ctx.setLineWidth(36); ctx.setStrokeColor((solid ?? lamp).cgColor); ctx.strokePath()
  ctx.restoreGState()
  ctx.restoreGState()
}

/// Opaque images get no alpha channel at all: App Store Connect rejects an app icon that has one.
func png(_ name: String, _ size: Int, opaque: Bool, dir: String = out, _ draw: (CGRect) -> Void) {
  let info = opaque ? CGImageAlphaInfo.noneSkipLast : .premultipliedLast
  let cg = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                     space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: info.rawValue)!
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(cgContext: cg, flipped: false)
  draw(CGRect(x: 0, y: 0, width: size, height: size))
  NSGraphicsContext.restoreGraphicsState()
  let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: "\(dir)/\(name)") as CFURL, "public.png" as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, cg.makeImage()!, nil)
  CGImageDestinationFinalize(dest)
}

// App Store / iOS: full-bleed square, no transparency (iOS rounds the corners itself).
png("icon.png", 1024, opaque: true) { r in background(r); mark(in: r) }
// Android adaptive icon: the system draws the background colour (app.json) and crops to its own shape,
// so the mark sits in the middle 2/3 that every shape keeps.
png("android-icon-foreground.png", 512, opaque: false) { r in mark(in: r.insetBy(dx: r.width * 0.17, dy: r.height * 0.17)) }
png("android-icon-monochrome.png", 432, opaque: false) { r in mark(in: r.insetBy(dx: r.width * 0.17, dy: r.height * 0.17), solid: .white) }
// Splash: the mark alone on the splash background colour.
png("splash-icon.png", 512, opaque: false) { r in mark(in: r) }
png("favicon.png", 48, opaque: true) { r in background(r); mark(in: r) }
// Mac app (mac/): the Dock icon, and the menu bar icon as a black template image that macOS tints itself.
png("icon.png", 1024, opaque: false, dir: "mac") { r in
  let tile = r.insetBy(dx: r.width * 0.1, dy: r.height * 0.1)  // macOS icons are a rounded tile with a margin
  NSBezierPath(roundedRect: tile, xRadius: tile.width * 0.225, yRadius: tile.width * 0.225).addClip()
  background(tile); mark(in: tile)
}
for (name, size) in [("trayTemplate.png", 18), ("trayTemplate@2x.png", 36)] {
  png(name, size, opaque: false, dir: "mac") { r in mark(in: r.insetBy(dx: -r.width * 0.06, dy: -r.height * 0.06), solid: .black) }
}
// Kestrel Pro's other app icons (plugins/with-app-icons.js puts them in the iOS asset catalog).
png("icon-night.png", 1024, opaque: true) { r in background(r, [0.11, 0.15, 0.30], [0.03, 0.04, 0.11]); mark(in: r) }
png("icon-forest.png", 1024, opaque: true) { r in background(r, [0.10, 0.24, 0.17], [0.02, 0.08, 0.05]); mark(in: r) }
png("icon-daylight.png", 1024, opaque: true) { r in
  background(r, [1.0, 0.97, 0.90], [0.94, 0.86, 0.72])
  mark(in: r, solid: NSColor(srgbRed: 0.16, green: 0.10, blue: 0.07, alpha: 1))
}
png("icon-mono.png", 1024, opaque: true) { r in background(r, [0.12, 0.12, 0.12], [0, 0, 0]); mark(in: r, solid: .white) }
print("Wrote icon images to \(out) and mac")
