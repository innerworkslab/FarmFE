// src/redux/features/setup/FoodApiSlice.ts

import { farmApi } from "@/redux/services/farmApi";

export interface Food {
  id: number;
  code: string;
  name: string;
  food_category_id: number;
  food_category?: FoodCategory | null;
  purchase_price: string | number;
  unit_roles?: { base_unit: { id: number; name: string; code: string }; conversion_unit: { id: number; name: string; code: string }; conversion_factor: string | number; conversion_direction: string };
  uom_conversion: number;
  consumption_uom_id: number;
  purchase_uom_id: number;
  stock_uom_id: number;
  default_supplier_id?: number | null;
  batch_tracking: boolean;
  expiry_tracking: boolean;
  status: "active" | "inactive";
  version?: number;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
  consumption_uom?: { id: number; name: string; symbol: string };
  purchase_uom?: { id: number; name: string; symbol: string };
  stock_uom?: { id: number; name: string; symbol: string };
  default_supplier?: { id: number; name: string; code: string } | null;
}

export interface FoodListResponse {
  data: Food[];
  links?: Record<string, unknown>;
  meta?: {
    current_page?: number;
    last_page?: number;
    per_page?: number;
    total?: number;
    [key: string]: unknown;
  };
}

export interface SingleFoodResponse {
  data: Food;
  message?: string;
}

export interface FoodPayload {
  code?: string;
  name: string;
  food_category_id: number;
  purchase_price?: number;
  uom_conversion: number;
  consumption_uom_id: number;
  purchase_uom_id: number;
  stock_uom_id: number;
  default_supplier_id?: number | null;
  batch_tracking: boolean;
  expiry_tracking: boolean;
  status?: "active" | "inactive";
}

export interface FoodCategory {
  id: number;
  name: string;
  status: "active" | "inactive" | string;
  version?: number;
  created_at?: string;
  updated_at?: string;
}

export interface FoodCategoryListResponse {
  data: FoodCategory[];
  meta?: { current_page?: number; last_page?: number; per_page?: number; total?: number; [key: string]: unknown };
}

export interface FoodCategoryResponse {
  data: FoodCategory;
  message?: string;
}

export const foodApiSlice = farmApi.injectEndpoints({
  endpoints: (builder) => ({
    getFoods: builder.query<
      FoodListResponse,
      { per_page?: number; page?: number; search?: string } | void
    >({
      query: (params) => {
        const queryParams = new URLSearchParams();
        if (params?.per_page) queryParams.append("per_page", params.per_page.toString());
        if (params?.page) queryParams.append("page", params.page.toString());
        if (params?.search) queryParams.append("search", params.search);
        const str = queryParams.toString();
        return `setup/foods${str ? `?${str}` : ""}`;
      },
      providesTags: ["foods"],
    }),

    getFood: builder.query<SingleFoodResponse, number | string>({
      query: (id) => `setup/foods/${id}`,
      providesTags: ["foods"],
    }),

    createFood: builder.mutation<SingleFoodResponse, FoodPayload>({
      query: (payload) => ({
        url: "setup/foods",
        method: "POST",
        body: { ...payload, base_uom_id: payload.stock_uom_id, conversion_uom_id: payload.purchase_uom_id },
      }),
      invalidatesTags: ["foods"],
    }),

    updateFood: builder.mutation<
      SingleFoodResponse,
      { id: number | string } & Partial<FoodPayload>
    >({
      query: ({ id, ...payload }) => ({
        url: `setup/foods/${id}`,
        method: "POST",
        body: { ...payload, base_uom_id: payload.stock_uom_id, conversion_uom_id: payload.purchase_uom_id },
      }),
      invalidatesTags: ["foods"],
    }),

    toggleFoodStatus: builder.mutation<SingleFoodResponse, number | string>({
      query: (id) => ({
        url: `setup/foods/${id}/toggle-status`,
        method: "POST",
      }),
      invalidatesTags: ["foods"],
    }),

    deleteFood: builder.mutation<{ message: string }, number | string>({
      query: (id) => ({
        url: `setup/foods/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["foods"],
    }),

    getFoodCategories: builder.query<FoodCategoryListResponse, { status?: string; search?: string; per_page?: number } | void>({
      query: (params) => {
        const query = new URLSearchParams();
        if (params?.status) query.set("status", params.status);
        if (params?.search) query.set("search", params.search);
        if (params?.per_page) query.set("per_page", String(params.per_page));
        const value = query.toString();
        return `setup/food-categories${value ? `?${value}` : ""}`;
      },
      providesTags: ["foodCategories"],
    }),
    createFoodCategory: builder.mutation<FoodCategoryResponse, { name: string }>({
      query: (body) => ({ url: "setup/food-categories", method: "POST", body }),
      invalidatesTags: ["foodCategories"],
    }),
    updateFoodCategory: builder.mutation<FoodCategoryResponse, { id: number; name: string }>({
      query: ({ id, ...body }) => ({ url: `setup/food-categories/${id}`, method: "POST", body }),
      invalidatesTags: ["foodCategories", "foods"],
    }),
    toggleFoodCategoryStatus: builder.mutation<FoodCategoryResponse, number>({
      query: (id) => ({ url: `setup/food-categories/${id}/toggle-status`, method: "POST" }),
      invalidatesTags: ["foodCategories", "foods"],
    }),
    deleteFoodCategory: builder.mutation<{ message: string }, number>({
      query: (id) => ({ url: `setup/food-categories/${id}`, method: "DELETE" }),
      invalidatesTags: ["foodCategories", "foods"],
    }),
  }),
});

export const {
  useGetFoodsQuery,
  useGetFoodQuery,
  useCreateFoodMutation,
  useUpdateFoodMutation,
  useToggleFoodStatusMutation,
  useDeleteFoodMutation,
  useGetFoodCategoriesQuery,
  useCreateFoodCategoryMutation,
  useUpdateFoodCategoryMutation,
  useToggleFoodCategoryStatusMutation,
  useDeleteFoodCategoryMutation,
} = foodApiSlice;
