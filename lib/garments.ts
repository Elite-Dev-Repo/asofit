export type Garment = { id: string; name: string; title: string; note: string; image: string; fabric: string };
export const GARMENTS: Garment[] = [
  { id: "ankara-dress", name: "Ankara Aso-Ebi Dress", title: "Ankara wax print aso-ebi dress", note: "Wax print, fitted bodice, party ready.", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/80/A_Nigerian_lady_in_Ankara_clothing.jpg/960px-A_Nigerian_lady_in_Ankara_clothing.jpg", fabric: "Ankara wax print" },
  { id: "agbada", name: "Grand Agbada", title: "Nigerian agbada flowing robe outfit", note: "Wide sleeves, flowing robe, cap to match.", image: "https://upload.wikimedia.org/wikipedia/commons/6/6f/Agbada_dress.jpg", fabric: "Aso-oke / guinea brocade" },
  { id: "yoruba-native", name: "Yoruba Native Set", title: "Yoruba native buba and sokoto outfit", note: "Buba top and sokoto trousers, clean lines.", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/54/Typical_yoruba_man_outfit.jpg/960px-Typical_yoruba_man_outfit.jpg", fabric: "Cotton / senator material" },
  { id: "aso-oke", name: "Adire Occasion Look", title: "Adire tie-dye traditional occasion outfit", note: "Tie-dye adire, occasion styling.", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8b/Maiden_yoruba_outfit.jpg/960px-Maiden_yoruba_outfit.jpg", fabric: "Adire" },
  { id: "satin-asoebi", name: "Satin Aso-Ebi Gown", title: "Satin aso-ebi evening gown dress", note: "Smooth satin drape for weddings.", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6e/A_Nigerian_lady_in_a_Satin_dress.jpg/960px-A_Nigerian_lady_in_a_Satin_dress.jpg", fabric: "Satin" },
  { id: "ankara-two", name: "Ankara Two-Piece", title: "Ankara wax print two piece outfit", note: "Bold print, modern two-piece cut.", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/67/A_Nigerian_lady_in_Ankara_clothing2.jpg/960px-A_Nigerian_lady_in_Ankara_clothing2.jpg", fabric: "Ankara wax print" },
];
export const VIEWS = ["front", "left", "back", "right"] as const;
export type View = (typeof VIEWS)[number];
