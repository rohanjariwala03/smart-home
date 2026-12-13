// Draws the tvOS icon layers and Top Shelf images from the Kestrel app icon.
// usage, from the repo root: swift tv/make-art.swift  (writes straight into the asset catalog)
import AppKit

// Lifts the bird off the 1024 px app icon: alpha from how far each pixel's red is from the background's.
let bird: NSImage = {
  let src = NSImage(contentsOfFile: "assets/images/icon.png")!.cgImage(forProposedRect: nil, context: nil, hints: nil)!
  let w = src.width, h = src.height
  var px = [UInt8](repeating: 0, count: w * h * 4)
  let ctx = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  ctx.draw(src, in: CGRect(x: 0, y: 0, width: w, height: h))
  for i in stride(from: 0, to: px.count, by: 4) {
    let a = min(1, max(0, (Double(px[i]) / 255 - 0.1) / 0.85))  // red: ~0.1 on the background, ~0.95 on the bird
    px[i] = UInt8(242 * a); px[i + 1] = UInt8(165 * a); px[i + 2] = UInt8(65 * a); px[i + 3] = UInt8(255 * a)
  }
  return NSImage(cgImage: ctx.makeImage()!, size: NSSize(width: w, height: h))
}()
let out = "tv/KestrelTV/Assets.xcassets/App Icon & Top Shelf Image.brandassets"
// The bird's box inside the 1024 px icon, y up.
let crop = NSRect(x: 160, y: 262, width: 702, height: 500)  // in image points, y up

func png(_ name: String, _ w: Int, _ h: Int, _ draw: (CGRect) -> Void) {
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4,
                             hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  draw(CGRect(x: 0, y: 0, width: w, height: h))
  NSGraphicsContext.restoreGraphicsState()
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(out)/\(name)"))
}

func background(_ r: CGRect) {
  NSGradient(starting: NSColor(srgbRed: 0.11, green: 0.125, blue: 0.16, alpha: 1),
             ending: NSColor(srgbRed: 0.05, green: 0.055, blue: 0.07, alpha: 1))!.draw(in: r, angle: -90)
}

func drawBird(height: CGFloat, centre: CGPoint) {
  let w = height * crop.width / crop.height
  bird.draw(in: NSRect(x: centre.x - w / 2, y: centre.y - height / 2, width: w, height: height), from: crop, operation: .sourceOver, fraction: 1)
}

func icon(_ stack: String, _ scale: String, _ w: Int, _ h: Int) {
  png("\(stack).imagestack/Back.imagestacklayer/Content.imageset/back\(scale).png", w, h) { background($0) }
  png("\(stack).imagestack/Front.imagestacklayer/Content.imageset/front\(scale).png", w, h) { r in
    drawBird(height: r.height * 0.5, centre: CGPoint(x: r.midX, y: r.midY))
  }
}
icon("App Icon", "", 400, 240); icon("App Icon", "@2x", 800, 480); icon("App Icon - App Store", "", 1280, 768)

func shelf(_ name: String, _ w: Int, _ h: Int) {
  png(name, w, h) { r in
    background(r)
    let s = r.height / 720
    drawBird(height: 220 * s, centre: CGPoint(x: r.midX - 390 * s, y: r.midY))
    let text = NSAttributedString(string: "Kestrel", attributes: [
      .font: NSFont.systemFont(ofSize: 150 * s, weight: .semibold), .foregroundColor: NSColor(white: 0.95, alpha: 1)])
    let size = text.size()
    text.draw(at: CGPoint(x: r.midX - 170 * s, y: r.midY - size.height / 2))
  }
}
shelf("Top Shelf Image.imageset/shelf.png", 1920, 720); shelf("Top Shelf Image.imageset/shelf@2x.png", 3840, 1440)
shelf("Top Shelf Image Wide.imageset/wide.png", 2320, 720); shelf("Top Shelf Image Wide.imageset/wide@2x.png", 4640, 1440)
