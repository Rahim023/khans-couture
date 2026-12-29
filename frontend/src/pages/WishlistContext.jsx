import {notifyShopping} from "../components/ShoppingNotice";
import {watchSession} from "../services/session";
// src/pages/WishlistContext.jsx
import React, { createContext, useContext, useState, useEffect } from "react";
import axios from "axios";
import { API_BASE_URL } from "../services/api";

const WishlistContext = createContext();
export const useWishlist = () => useContext(WishlistContext);

export const WishlistProvider = ({ children }) => {
  const [wishlist, setWishlist] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showLoginModal, setShowLoginModal] = useState(false);


  const axiosInstance=React.useMemo(()=>{
    const axiosInstance = axios.create({ baseURL: API_BASE_URL });

    axiosInstance.interceptors.request.use((config) => {
      const token = localStorage.getItem("token");
      if (config.method === "get") config.timeout = 15000;
      if (token) config.headers.Authorization = `Bearer ${token}`;
      return config;
    });

    return axiosInstance;
  },[]);

  // 🔹 Resolve ID from ANY shape
  const resolveId = (item) => {
    if (!item) return null;

    if (item.productId) return String(item.productId);
    if (item._id) return String(item._id);
    if (item.id) return String(item.id);
    if (item.product && (item.product._id || item.product.id)) {
      return String(item.product._id || item.product.id);
    }
    return null;
  };

  // 🔹 Normalize wishlist item
  const normalize = (item) => {
    const prod = item.product || item;
    const id = resolveId(item) || resolveId(prod) || "unknown";

    return {
      id,
      title: prod.title || item.title || "Untitled Product",
      img: prod.img || item.img || prod.images?.[0] || "",
      price: prod.price || item.price || 0,
      size: item.size,
      ...item,
    };
  };

  // 🔹 Load wishlist on mount
  useEffect(() => {
    let mounted=true;
    const load = async () => {
      const token = localStorage.getItem("token");
      if (!token) {
        // Load guest wishlist from localStorage
        try {
          const guest = getGuestWishlist();
          setWishlist((guest || []).map(normalize));
        } catch (e) {
          setWishlist([]);
        }
        setLoading(false);
        return;
      }

      try {
        // If logged in, merge guest wishlist then fetch server wishlist
        await mergeGuestWishlist();
        const res = await axiosInstance.get("/wishlist");
        if(mounted&&localStorage.getItem("token")===token)setWishlist((res.data.items || []).map(normalize));
      } catch (err) {
        console.error("Wishlist fetch error:", err.response?.data || err);
      } finally {
        if(mounted&&localStorage.getItem("token")===token)setLoading(false);
      }
    };

    load();
    const stop=watchSession(()=>{setWishlist([]);setLoading(true);load()});
    return ()=>{mounted=false;stop()};
  }, []);

  // Guest wishlist helpers
  const GUEST_KEY = "rt_guest_wishlist";
  const getGuestWishlist = () => {
    try {
      const rows = JSON.parse(localStorage.getItem(GUEST_KEY) || "[]");
      return Array.isArray(rows) ? rows.filter(item => item && typeof item === "object" && !Array.isArray(item)) : [];
    } catch (e) {
      return [];
    }
  };
  const saveGuestWishlist = (items) => {
    localStorage.setItem(GUEST_KEY, JSON.stringify(items || []));
  };
  const clearGuestWishlist = () => localStorage.removeItem(GUEST_KEY);

  // Merge guest wishlist into server on login
  const mergeGuestWishlist = async () => {
    const guest = getGuestWishlist();
    if (!guest || guest.length === 0) return;

    try {
      for (const it of guest) {
        const productId = resolveId(it) || it.productId || it.id || it._id;
        if (!productId) continue;
        await axiosInstance.post("/wishlist/add", { productId: String(productId) });
      }
      clearGuestWishlist();
    } catch (err) {
      console.warn("Failed merging guest wishlist:", err.response?.data || err);
    }
  };

  // 🔹 Add product
  const addToWishlist = async (product) => {
    try{
      const ok=await savePiece(product);
      return notifyShopping("wishlist",ok,product?.title);
    }catch(error){
      return notifyShopping("wishlist",false,null,error.response?.data?.message || error.message);
    }
  };
  const savePiece = async (product) => {
    const token = localStorage.getItem("token");

    const productId = resolveId(product);

    if (!productId) {
      console.error("❌ Product ID missing in addToWishlist:", product);
      return false;
    }

    // If not authenticated, save to guest wishlist
    if (!token) {
      try {
        const guest = getGuestWishlist();
        if (!guest.some((item) => resolveId(item) === String(productId))) {
          guest.push({ ...product, productId: String(productId) });
        }
        saveGuestWishlist(guest);
        setWishlist((guest || []).map(normalize));
        return true;
      } catch (e) {
        console.error("Guest wishlist save failed:", e);
        return false;
      }
    }

    try {
      const res = await axiosInstance.post("/wishlist/add", {
        productId: String(productId),
      });

      setWishlist((res.data.items || []).map(normalize));
      return true;
    } catch (err) {
      throw err;
    }
  };

  // 🔹 Remove product
  const removeFromWishlist = async (id) => {
    const token = localStorage.getItem("token");
    if (!token) {
      // Remove from guest wishlist
      try {
        const guest = getGuestWishlist().filter((g) => (g.productId || g.id || g._id) !== String(id));
        saveGuestWishlist(guest);
        setWishlist((guest || []).map(normalize));
        return true;
      } catch (e) {
        console.error("Guest wishlist remove failed:", e);
        return false;
      }
    }

    try {
      const res = await axiosInstance.delete(`/wishlist/${String(id)}`);
      setWishlist((res.data.items || []).map(normalize));
      return true;
    } catch (err) {
      console.error("Wishlist remove error:", err.response?.data || err);
      return false;
    }
  };

  return (
    <WishlistContext.Provider
      value={{ wishlist, loading, addToWishlist, removeFromWishlist, showLoginModal, setShowLoginModal }}
    >
      {children}
    </WishlistContext.Provider>
  );
};
