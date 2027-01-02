import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

export function AuthProvider({ children }) {
  // Customer: signed-in account (phone + password) + VIP status
  const [ctoken, setCtoken] = useState(() => localStorage.getItem('vh_ctoken') || '');
  const [user, setUser] = useState(() => read('vh_cuser'));
  const [phone, setPhoneState] = useState(() => localStorage.getItem('vh_phone') || read('vh_cuser')?.phone || '');
  const [member, setMember] = useState(null); // {is_member,name,plan,expiry}
  // Admin
  const [adminToken, setAdminToken] = useState(() => sessionStorage.getItem('vh_admin') || '');

  const rememberPhone = (p) => { localStorage.setItem('vh_phone', p); setPhoneState(p); };
  const forgetPhone = () => { localStorage.removeItem('vh_phone'); setPhoneState(''); setMember(null); };

  const verify = useCallback(async (p) => {
    const r = await api.verifyMember(p);
    setMember(r.is_member ? r : null);
    rememberPhone(p);
    return r;
  }, []);

  const finishLogin = (res) => {
    localStorage.setItem('vh_ctoken', res.token); localStorage.setItem('vh_cuser', JSON.stringify(res.user));
    setCtoken(res.token); setUser(res.user); rememberPhone(res.user.phone);
    api.verifyMember(res.user.phone).then((r) => setMember(r.is_member ? r : null)).catch(() => {});
    return res.user;
  };
  const login = async (p, password) => finishLogin(await api.customerLogin(p, password));
  const register = async (b) => finishLogin(await api.customerRegister(b));
  const changePassword = (current, next) => api.customerChangePassword({ current_password: current, new_password: next }, ctoken);
  const setEmail = async (email, currentPassword) => {
    const r = await api.customerSetEmail({ email, current_password: currentPassword }, ctoken);
    const u = { ...user, email_masked: r.email_masked }; localStorage.setItem('vh_cuser', JSON.stringify(u)); setUser(u); return r;
  };
  const logout = () => { localStorage.removeItem('vh_ctoken'); localStorage.removeItem('vh_cuser'); setCtoken(''); setUser(null); setMember(null); };

  const adminLogin = async (u, p) => { const { token } = await api.admin().login(u, p); sessionStorage.setItem('vh_admin', token); setAdminToken(token); };
  const adminLogout = () => { sessionStorage.removeItem('vh_admin'); setAdminToken(''); };

  // restore VIP status for a remembered / signed-in phone once
  useEffect(() => { if (phone) api.verifyMember(phone).then((r) => setMember(r.is_member ? r : null)).catch(() => {}); }, []); // eslint-disable-line

  const value = useMemo(() => ({ phone, member, verify, rememberPhone, forgetPhone, user, ctoken, loggedIn: !!ctoken, login, register, logout, changePassword, setEmail, adminToken, adminLogin, adminLogout }), [phone, member, user, ctoken, adminToken, verify]); // eslint-disable-line
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
