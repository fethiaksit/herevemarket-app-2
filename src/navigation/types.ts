import { ProductDto } from "../services/api/products";

export type MainStackParamList = {
  Home: undefined;
  Search: { initialQuery?: string; initialCategory?: string } | undefined;
  ProductDetail: { product: ProductDto };
  Checkout: undefined;
  Orders: undefined;
  Account: undefined;
  EditProfile: undefined;
  AddressList: undefined;
  Favorites: undefined;
  PaymentMethods: undefined;
  AuthLanding: undefined;
  Login: { prefillEmail?: string; registrationSuccess?: boolean } | undefined;
  Register: undefined;
};

export type RootStackParamList = MainStackParamList & {
  CategoryProducts: {
    categoryId: string;
    categoryName: string;
    products: ProductDto[];
  };
};
