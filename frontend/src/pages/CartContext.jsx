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
  const saveGuestCart = (items) => {
    localStorage.setItem(GUEST_KEY, JSON.stringify(items || []));
  };
  const clearGuestCart = () => localStorage.removeItem(GUEST_KEY);

  // Fetch server cart if token present, otherwise load guest cart
  useEffect(() => {
    let mounted = true;

    const fetchCart = async () => {
      const token = localStorage.getItem("token");
      if (!isValidToken(token)) {
        // Load guest cart into UI
        const guest = getGuestCart();
        if (mounted) setCart((guest || []).map(normalizeItem));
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

    if (!isValidToken(token)) {
      localStorage.removeItem("token");
      window.dispatchEvent(new Event("kc-session"));
      localStorage.removeItem("user");
      // If not authenticated, save to guest cart and show login modal
      try {
        const guest = getGuestCart();
        const guestItem = {
          productId: String(productId),
          title: product.title,
          price: Number(product.price) || 0,
          img: product.img,
          quantity: Number(product.quantity) || 1,
          size: product.size,
          colour: product.colour || product.color || "",
          sku: product.sku || "",
          slug: product.slug || "",
          requiresSize: Boolean(product.requiresSize),
        };
        const existing = guest.find((item) =>
          String(item.productId || item.id || item._id) === String(productId) &&
          String(item.size || "") === String(product.size || "") &&
          String(item.colour || item.color || "") === String(product.colour || product.color || "")
        );
        // Guest additions bypass the authenticated server-side selection endpoint.
        const { checkBag } = await import("../storefront/Selection");
        await checkBag([...guest.filter(line => resolveProductId(line) === String(productId)), guestItem]);
        if (JSON.stringify(guest) !== JSON.stringify(getGuestCart())) return false;
        if (existing) existing.quantity = Number(existing.quantity || 1) + guestItem.quantity;
        else guest.push(guestItem);
        saveGuestCart(guest);
        setCart(guest.map(normalizeItem));
        return true;
      } catch (e) {
        throw e;
      }
    }

    try {
      const payload = {
        productId: String(productId),
        title: product.title,
        price: Number(product.price),
        img: product.img,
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
  const removeFromCart = async (id, size, colour) => {
    const token = localStorage.getItem("token");
    if (!isValidToken(token)) {
      try {
        const next = getGuestCart().filter((item) => !(
          resolveProductId(item) === String(id) &&
          String(item.size || "") === String(size || "") &&
          String(item.colour || item.color || "") === String(colour || "")
        ));
        saveGuestCart(next);
        setCart(next.map(normalizeItem));
        return true;
      } catch (error) {
        console.error("Guest cart remove failed:", error);
        return false;
      }
    }

    try {
      const targetId = String(id || "").trim();
      if (!targetId) {
        return false;
      }

      const res = await axiosInstance.delete(`/cart/${targetId}`, {
        params: {
          size: size || "",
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
    if (!isValidToken(token)) {
      try {
        clearGuestCart();
        setCart([]);
        return true;
      } catch (error) {
        console.error("Guest cart clear failed:", error);
        return false;
      }
    }

    try {
      await axiosInstance.delete("/cart/clear");
      setCart([]);
      return true;
    } catch (err) {
      console.error("Clear error:", err.response?.data || err);
      return false;
    }
  };

  const updateGuestQuantity = (id, size, colour, quantity) => {
    if (isValidToken(localStorage.getItem("token")) || !Number.isSafeInteger(quantity) || quantity < 1) return false;
    try {
      const next = getGuestCart().map((item) =>
        resolveProductId(item) === String(id) &&
        String(item.size || "") === String(size || "") &&
        String(item.colour || item.color || "") === String(colour || "")
          ? { ...item, quantity }
          : item
      );
      saveGuestCart(next);
      setCart(next.map(normalizeItem));
      return true;
    } catch (error) {
      console.error("Guest cart quantity update failed:", error);
      return false;
    }
  };

  async function addSelection(items) {
    if (isValidToken(localStorage.getItem("token"))) {
      const {data}=await axiosInstance.post("/cart/selection",{items});
      setCart(data.items.map(normalizeItem));return;
    }
    const next=getGuestCart();
    for(const {stock,tracked,...item} of items){
      const same=next.filter(x=>resolveProductId(x)===item.productId);
      const old=same.find(x=>(x.size||"")===item.size&&(x.colour||x.color||"")===item.colour);
      const used=tracked?Number(old?.quantity||0):same.reduce((n,x)=>n+Number(x.quantity),0);
      if(used+item.quantity>stock)throw Error("Check stock and quantity already in your bag.");
      if(old)Object.assign(old,item,{quantity:Number(old.quantity)+item.quantity});else next.push(item);
    }
    saveGuestCart(next);setCart(next.map(normalizeItem));
  }
  async function setQuantity(item,quantity) {
    if(!isValidToken(localStorage.getItem("token")))return updateGuestQuantity(item.id,item.size,item.colour||item.color,quantity);
    const {data}=await axiosInstance.patch("/cart/quantity",{productId:item.id,size:item.size,colour:item.colour||item.color,previous:item.quantity,quantity});
    setCart(data.items.map(normalizeItem));return true;
  }
  return (
    <CartContext.Provider
      value={{ cart, refreshBag, mergeError, setQuantity, addSelection, addToCart, removeFromCart, clearCart, updateGuestQuantity, showLoginModal, setShowLoginModal }}
    >
      {children}
    </CartContext.Provider>
  );
};
