import { describe, expect, it } from "vitest";
import { bgClass, hexToBgToken, parseHexColor, resolveBgToken } from "../confluenceImport.js";





export function cases5_0():void {

    describe('parseHexColor', () => {
      it('accepts a 6-digit hex with or without a leading #', () => {
        expect(parseHexColor('#FFFAE6')).toBe('#fffae6');
        expect(parseHexColor('FFFAE6')).toBe('#fffae6');
      });

      it('expands a 3-digit hex', () => {
        expect(parseHexColor('#abc')).toBe('#aabbcc');
      });

      it('accepts rgb()/rgba() as a defensive fallback beyond the forms DEV-PLAN names', () => {
        expect(parseHexColor('rgb(255, 250, 230)')).toBe('#fffae6');
        expect(parseHexColor('rgba(255, 250, 230, 1)')).toBe('#fffae6');
      });

      it('treats a fully-transparent rgba() as no colour', () => {
        expect(parseHexColor('rgba(255, 250, 230, 0)')).toBeNull();
      });

      it('treats transparent/inherit/empty keywords as no colour', () => {
        expect(parseHexColor('transparent')).toBeNull();
        expect(parseHexColor('inherit')).toBeNull();
        expect(parseHexColor('')).toBeNull();
        expect(parseHexColor('   ')).toBeNull();
      });

      it('treats unrecognized text as no colour, without throwing (defensive: never fail the import over a colour it cannot parse)', () => {
        expect(parseHexColor('chartreuse')).toBeNull();
        expect(parseHexColor('not-a-colour-at-all')).toBeNull();
        expect(() => parseHexColor('¯\\_(ツ)_/¯')).not.toThrow();
      });
    });


    describe("hexToBgToken: Confluence's own reference palette (subtle + bold swatches, from this round's DEV-PLAN task)", () => {
      it('maps both yellow swatches to yellow', () => {
        expect(hexToBgToken('#FFFAE6')).toBe('yellow');
        expect(hexToBgToken('#FFF0B3')).toBe('yellow');
      });

      it('maps both green swatches to green', () => {
        expect(hexToBgToken('#E3FCEF')).toBe('green');
        expect(hexToBgToken('#ABF5D1')).toBe('green');
      });

      it('maps both blue swatches to blue', () => {
        expect(hexToBgToken('#DEEBFF')).toBe('blue');
        expect(hexToBgToken('#B3D4FF')).toBe('blue');
      });

      it('maps both red(-pink) swatches to red', () => {
        expect(hexToBgToken('#FFEBE6')).toBe('red');
        expect(hexToBgToken('#FFBDAD')).toBe('red');
      });

      it('maps both purple swatches to purple', () => {
        expect(hexToBgToken('#EAE6FF')).toBe('purple');
        expect(hexToBgToken('#C0B6F2')).toBe('purple');
      });

      it('maps both teal swatches to teal', () => {
        expect(hexToBgToken('#E6FCFF')).toBe('teal');
        expect(hexToBgToken('#B3F5FF')).toBe('teal');
      });

      it("maps both grey swatches to gray -- via the saturation check, NOT hue (see the next test for why that order matters)", () => {
        expect(hexToBgToken('#F4F5F7')).toBe('gray');
        expect(hexToBgToken('#DFE1E6')).toBe('gray');
      });

      it('a low-saturation hex reads as gray even though its bare hue would otherwise land in the blue bucket', () => {
        // #F4F5F7 (Confluence's own grey-subtle swatch) measures h~220 s~16% --
        // 220 alone sits inside the blue bucket (202-236deg). If saturation
        // weren't checked FIRST, Confluence's own grey swatch would come out
        // "blue". This is the actual reason for the DEV-PLAN's stated order
        // ("hex -> HSL, low saturation -> gray, otherwise the nearest bucket").
        expect(hexToBgToken('#F4F5F7')).toBe('gray');
      });

      it('a saturated custom colour in the red/yellow gap maps to orange -- no Confluence swatch lands here, but the token exists for the editor\'s own palette (round 17) and for a hand-picked colour on re-import', () => {
        expect(hexToBgToken('#ff8000')).toBe('orange'); // h=30deg, centred in the 25-40deg bucket
      });

      it('a saturated pink/magenta wraps back around 360deg into red', () => {
        expect(hexToBgToken('#ffc0cb')).toBe('red'); // h=349.5deg
      });
    });


    describe('resolveBgToken', () => {
      it('resolves a recognized colour straight through to its token', () => {
        expect(resolveBgToken('#FFFAE6')).toBe('yellow');
      });

      it('returns null for missing/empty/unrecognized input, never throwing', () => {
        expect(resolveBgToken(null)).toBeNull();
        expect(resolveBgToken(undefined)).toBeNull();
        expect(resolveBgToken('')).toBeNull();
        expect(resolveBgToken('not-a-colour')).toBeNull();
      });
    });


    describe('bgClass', () => {
      it('renders "sotai-bg-<token>" -- the contract shared with web/src/markdown/tableSyntax.ts (round 17)', () => {
        expect(bgClass('yellow')).toBe('sotai-bg-yellow');
        expect(bgClass('gray')).toBe('sotai-bg-gray');
      });
    });
}
