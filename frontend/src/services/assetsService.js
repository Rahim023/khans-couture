import { api } from "./api";

export const fetchAssets = async () => {
  const response = await api.get("/assets");
  return response.data;
};
