import {notifyShopping} from "../components/ShoppingNotice";
import {watchSession} from "../services/session";
// src/pages/CartContext.jsx
import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import axios from "axios";
import { API_BASE_URL } from "../services/api";

const CartContext = createContext();
export const useCart = () => useContext(CartContext);

const resolveProductId = (product) => {
  if (!product) return "";
  return String(product.productId || product.id || product._id || "").trim();
};

export const CartProvider = ({ children }) => {
  const [mergeError,setMergeError]=useState("");
  const [cart, setCart] = useState([]);
  const [showLoginModal, setShowLoginModal] = useState(false);

  const BASE_URL = API_BASE_URL;

  // 🔥 Axios instance that ALWAYS fetches latest token
  const isValidToken = (token) => !!token && token.split(".").length === 3;
  const axiosInstance=React.useMemo(()=>{
    const axiosInstance = axios.create({ baseURL: BASE_URL });



    axiosInstance.interceptors.request.use((config) => {
      if (config.method === "get") config.timeout = 15000;
      const token = localStorage.getItem("token");
      if (isValidToken(token)) config.headers.Authorization = `Bearer ${token}`;
      else {
        delete config.headers.Authorization;
      }
      return config;
    });

    axiosInstance.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401 && error.config?.headers?.Authorization === "Bearer "+localStorage.getItem("token")) {
          localStorage.removeItem("token");
          window.dispatchEvent(new Event("kc-session"));
          localStorage.removeItem("user");
          setShowLoginModal(true);
        }
        return Promise.reject(error);
      }
    );

    return axiosInstance;
  },[]);

  const normalizeItem = (item) => ({
    ...item,
    id: String(item.productId || item.id || item._id || ""),
    quantity: Number(item.quantity || 1),
  });
  // Guest storage helpers (local, private to this browser)
  const GUEST_KEY = "rt_guest_cart";
  const getGuestCart = () => {
    try {
      const rows = JSON.parse(localStorage.getItem(GUEST_KEY) || "[]");
      return Array.isArray(rows) ? rows.filter(item => item && typeof item === "object" && !Array.isArray(item)) : [];
    } catch (e) {
      return [];
    }
  };
  const clearGuestCart = () => localStorage.removeItem(GUEST_KEY);

  // Fetch server cart if token present, otherwise hide any legacy bag until login
  useEffect(() => {
    let mounted = true;

    const fetchCart = async () => {
      const token = localStorage.getItem("token");
      if (!isValidToken(token)) {
        if (mounted) setCart([]);
        return;
      }

      try {
        // If logged in, first merge guest cart then fetch server cart
        setMergeError("");
        await mergeGuestCart();
        const res = await axiosInstance.get("/cart");
        if (mounted && localStorage.getItem("token")===token) setCart((res.data.items || []).map(normalizeItem));
      } catch (err) {
        if (mounted && token===localStorage.getItem("token")) setMergeError("Could not load your bag. Refresh to try again.");
      }
    };
    fetchCart();
    const stop=watchSession(()=>{setCart([]);fetchCart()});
    return ()=>{mounted=false;stop()};
  }, []);

  const merging=useRef(null);
  // One request per guest bag, even when React replays the mount effect.
  const mergeGuestCart = async () => {
    const guest = getGuestCart();
    if (!guest || guest.length === 0) return;

    if(merging.current)return merging.current;
    const items=guest.map(it=>({...it,productId:resolveProductId(it),quantity:Number(it.quantity||1)}));
    merging.current=axiosInstance.post("/cart/selection",{items})
      .then(clearGuestCart)
      .catch(err=>setMergeError(err.response?.data?.message||"Could not merge guest items."))
      .finally(()=>{merging.current=null;});
    return merging.current;
  };

  const refreshBag = async () => {
    const token = localStorage.getItem("token");
    if(!isValidToken(token))return;
    const {data}=await axiosInstance.get("/cart");
    if(localStorage.getItem("token")===token)setCart((data.items||[]).map(normalizeItem));
  };

  // ADD TO CART
  const addToCart = async (product) => {
    try{
      const ok=await savePiece(product);
      return notifyShopping("cart",ok,product?.title);
    }catch(error){
      return notifyShopping("cart",false,null,error.response?.data?.message || error.message);
    }
  };
  const savePiece = async (product) => {
    const token = localStorage.getItem("token");
    const productId = resolveProductId(product);

    if (!productId) {
      console.error("Add to cart failed: product ID missing", product);
      return false;
    }

    if (!isValidToken(token)) return false;

    try {
      const payload = {
        productId: String(productId),
        title: product.title,
        price: Number(product.price),
        img: product.img,
        stitching: !!product.stitching,
        quantity: Number(product.quantity) || 1,
        size: product.size,
        colour: product.colour || product.color || "",
        sku: product.sku || "",
        slug: product.slug || "",
        requiresSize: Boolean(product.requiresSize),
      };

      const res = await axiosInstance.post("/cart/selection", {items:[payload]});
      const items = res.data.items || [];
      setCart(items.map(normalizeItem));
      return true;
    } catch (err) {
      throw err;
    }
  };

  // REMOVE
  const removeFromCart = async (id, size, colour, stitching=false) => {
    const token = localStorage.getItem("token");
    if (!isValidToken(token)) return false;

    try {
      const targetId = String(id || "").trim();
      if (!targetId) {
        return false;
      }

      const res = await axiosInstance.delete(`/cart/${targetId}`, {
        params: {
          stitching, size: size || "",
          colour: colour || "",
        },
      });

      const nextItems = (res.data?.items || []).map(normalizeItem);
      setCart(nextItems);
      return true;
    } catch (err) {
      console.error("Remove error:", err.response?.data || err);
      return false;
    }
  };

  // CLEAR
  const clearCart = async () => {
    const token = localStorage.getItem("token");
    if (!isValidToken(token)) return false;

    try {
      await axiosInstance.delete("/cart/clear");
      setCart([]);
      return true;
    } catch (err) {
      console.error("Clear error:", err.response?.data || err);
      return false;
    }
  };

  async function addSelection(items) {
    if (!isValidToken(localStorage.getItem("token"))) throw Error("Sign in to add items.");
    const {data}=await axiosInstance.post("/cart/selection",{items});
    setCart(data.items.map(normalizeItem));
  }
  async function setQuantity(item,quantity) {
    if(!isValidToken(localStorage.getItem("token")))return false;
    const {data}=await axiosInstance.patch("/cart/quantity",{productId:item.id,size:item.size,colour:item.colour||item.color,stitching:!!item.stitching,previous:item.quantity,quantity});
    setCart(data.items.map(normalizeItem));return true;
  }
  return (
    <CartContext.Provider
      value={{ cart, refreshBag, mergeError, setQuantity, addSelection, addToCart, removeFromCart, clearCart, showLoginModal, setShowLoginModal }}
    >
      {children}
    </CartContext.Provider>
  );
};
