import { CategoryDto } from "../services/api/categories";
import { Address } from "../types";
import { Brand, PaymentMethod } from "../types/home";

export const CART_FOOTER_HEIGHT = 180;
export const CAMPAIGN_CATEGORY_ID = "campaign";
export const CAMPAIGN_CATEGORY_NAME = "Fırsatlar";

export const markalar: Brand[] = [
  { name: "Eti", image: require("../../assets/eti.png") },
  { name: "Ülker", image: require("../../assets/ulker.png") },
  { name: "Torku", image: require("../../assets/torku.png") },
  { name: "Axe", image: require("../../assets/cola.png") },
  { name: "Clear", image: require("../../assets/axe.png") },
  { name: "Domestos", image: require("../../assets/Domestos.png") },
  { name: "Dove", image: require("../../assets/Dove.png") },
  { name: "OMO", image: require("../../assets/OMO.png") },
  { name: "Signal", image: require("../../assets/signal.png") },
  { name: "Knorr", image: require("../../assets/knoor.png") },
];

export const placeholderImage = require("../../assets/logo.png");
// A neutral brand image remains when no live campaign art is available.
export const dailyDeals = [placeholderImage];

export const ensureCampaignCategory = (list: CategoryDto[]): CategoryDto[] => {
  const filtered = list.filter(
    (category) =>
      category.id !== CAMPAIGN_CATEGORY_ID &&
      category.name !== CAMPAIGN_CATEGORY_NAME
  );
  return [
    {
      id: CAMPAIGN_CATEGORY_ID,
      name: CAMPAIGN_CATEGORY_NAME,
      isActive: true,
      createdAt: new Date().toISOString(),
    },
    ...filtered,
  ];
};

export const initialAddresses: Address[] = [];
export const initialPaymentMethods: PaymentMethod[] = [
  { id: "cash", label: "Kapıda nakit", description: "Teslimatta tahsil edilir" },
  { id: "card", label: "Kapıda kart", description: "Teslimatta POS ile tahsil edilir" },
];
