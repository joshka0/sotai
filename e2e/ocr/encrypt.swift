import Foundation
import PDFKit

let source = URL(fileURLWithPath: CommandLine.arguments[1])
let target = URL(fileURLWithPath: CommandLine.arguments[2])
guard let document = PDFDocument(url: source),
      document.write(to: target, withOptions: [
        .userPasswordOption: "fixture-only", .ownerPasswordOption: "fixture-owner-only"
      ]),
      let encrypted = PDFDocument(url: target), encrypted.isEncrypted, encrypted.isLocked,
      encrypted.unlock(withPassword: "fixture-only") else {
    fatalError("Encrypted fixture could not be created and unlocked")
}
