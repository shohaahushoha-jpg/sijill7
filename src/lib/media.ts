/**
 * All user-attached monochrome noir videos & images served from /public/assets/aistudio.
 * Pure-black grounds allow `mix-blend-mode: screen` to fuse them seamlessly into #020203 void.
 */
export const MEDIA = {
  // 18 seamless-looping muted monochrome noir videos (faststart, zero audio, GOP=30)
  blossomVideo: '/assets/aistudio/blossom_seamless.mp4',
  blossomPoster: '/assets/aistudio/blossom_poster.jpg',
  blackHoleVideo: '/assets/aistudio/blackhole_seamless.mp4',
  blackHolePoster: '/assets/aistudio/blackhole_poster.jpg',
  eclipseDuelVideo: '/assets/aistudio/eclipse_seamless.mp4',
  eclipsePoster: '/assets/aistudio/eclipse_poster.jpg',
  cosmicDustVideo: '/assets/aistudio/cosmic_seamless.mp4',
  cosmicPoster: '/assets/aistudio/cosmic_poster.jpg',
  eyeVideo: '/assets/aistudio/eye_seamless.mp4',
  eyePoster: '/assets/aistudio/eye_poster.jpg',
  owlVideo: '/assets/aistudio/owl_seamless.mp4',
  owlPoster: '/assets/aistudio/owl_poster.jpg',
  stormRiderVideo: '/assets/aistudio/storm_rider_seamless.mp4',
  stormRiderPoster: '/assets/aistudio/storm_rider_poster.jpg',
  crowHandsVideo: '/assets/aistudio/crow_hands_seamless.mp4',
  crowHandsPoster: '/assets/aistudio/crow_hands_poster.jpg',
  mistBladeVideo: '/assets/aistudio/mist_blade_seamless.mp4',
  mistBladePoster: '/assets/aistudio/mist_blade_poster.jpg',
  duelSteelVideo: '/assets/aistudio/duel_steel_seamless.mp4',
  duelSteelPoster: '/assets/aistudio/duel_steel_poster.jpg',
  horseFireVideo: '/assets/aistudio/horse_fire_seamless.mp4',
  horseFirePoster: '/assets/aistudio/horse_fire_poster.jpg',
  chessNoirVideo: '/assets/aistudio/chess_noir_seamless.mp4',
  chessNoirPoster: '/assets/aistudio/chess_noir_poster.jpg',
  katanaFieldVideo: '/assets/aistudio/katana_field_seamless.mp4',
  katanaFieldPoster: '/assets/aistudio/katana_field_poster.jpg',
  burningChairVideo: '/assets/aistudio/burning_chair_seamless.mp4',
  burningChairPoster: '/assets/aistudio/burning_chair_poster.jpg',
  quietLibraryVideo: '/assets/aistudio/quiet_library_seamless.mp4',
  quietLibraryPoster: '/assets/aistudio/quiet_library_poster.jpg',
  stormShipVideo: '/assets/aistudio/storm_ship_seamless.mp4',
  stormShipPoster: '/assets/aistudio/storm_ship_poster.jpg',
  deepSinkingVideo: '/assets/aistudio/deep_sinking_seamless.mp4',
  deepSinkingPoster: '/assets/aistudio/deep_sinking_poster.jpg',
  fireHandshakeVideo: '/assets/aistudio/fire_handshake_seamless.mp4',
  fireHandshakePoster: '/assets/aistudio/fire_handshake_poster.jpg',
  // 9 monochrome noir artworks
  clock: '/assets/aistudio/image_fb1b6cbf.png',
  brushArc: '/assets/aistudio/image_f3f3f302.png',
  sigil: '/assets/aistudio/image_8237f7e9.png',
  infinity: '/assets/aistudio/image_88dfd979.png',
  blueStar: '/assets/aistudio/image_250ddccf.png',
  halftoneStars: '/assets/aistudio/image_c0fd1f7c.png',
  butterfly: '/assets/aistudio/image_195942b3.png',
  flameWalker: '/assets/aistudio/image_0ecc53d3.png',
  vinyl: '/assets/aistudio/image_93569c78.png',
  // User-supplied official S-quill site logo
  brandLogo: '/assets/aistudio/image_f1cc3eff.png',
} as const;

export const CORE_AMBIENT_VIDEOS: string[] = [
  MEDIA.blossomVideo,
  MEDIA.eyeVideo,
  MEDIA.cosmicDustVideo,
  MEDIA.eclipseDuelVideo,
];

export const ALL_AMBIENT_VIDEOS: string[] = [
  MEDIA.blossomVideo,
  MEDIA.eyeVideo,
  MEDIA.cosmicDustVideo,
  MEDIA.eclipseDuelVideo,
  MEDIA.owlVideo,
  MEDIA.stormRiderVideo,
  MEDIA.crowHandsVideo,
  MEDIA.mistBladeVideo,
  MEDIA.duelSteelVideo,
  MEDIA.horseFireVideo,
  MEDIA.chessNoirVideo,
  MEDIA.katanaFieldVideo,
  MEDIA.burningChairVideo,
  MEDIA.quietLibraryVideo,
  MEDIA.stormShipVideo,
  MEDIA.deepSinkingVideo,
  MEDIA.fireHandshakeVideo,
  MEDIA.blackHoleVideo,
];

