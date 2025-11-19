# Image Size Guide for FaceShine App

## Category Boxes (Search Page)

**Current Display Size:** 128x128 pixels  
**Recommended Image Size:** 
- **256x256px** (2x for standard retina)
- **384x384px** (3x for high-DPI displays)

**Aspect Ratio:** 1:1 (Square)  
**Format:** JPG or PNG  
**File Size:** Keep under 100KB per image

**Location:** `shopifyApp/app/search.tsx` - Top Categories section

---

## Banners (Home Page)

**Current Display Size:** 
- Width: Screen width - 32px (typically 343-382px)
- Height: 180px

**Recommended Image Size:**
- **750x360px** (2x for standard retina - iPhone)
- **828x400px** (2x for larger screens - Android)

**Aspect Ratio:** ~2:1 (width:height)  
**Format:** JPG (recommended for smaller file size)  
**File Size:** Keep under 200KB per image

**Location:** `shopifyApp/app/(tabs)/index.tsx` - BannerRow component

---

## Notes

1. **Retina Display Support:** Always provide images at 2x or 3x resolution for crisp display on retina screens
2. **File Optimization:** Compress images before uploading to reduce load times
3. **Format Guidelines:**
   - Use JPG for photos/complex images (banners)
   - Use PNG for simple graphics/logos (categories can use either)
4. **Loading Performance:** Keep file sizes small to ensure fast loading on mobile networks

---

## Quick Reference

| Image Type | Display Size | Recommended Size | Aspect Ratio | Format |
|------------|--------------|------------------|--------------|--------|
| Category Box | 128x128px | 256x256px or 384x384px | 1:1 (Square) | JPG/PNG |
| Banner | ~343x180px | 750x360px or 828x400px | ~2:1 | JPG |

