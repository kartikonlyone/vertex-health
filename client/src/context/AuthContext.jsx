import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  // Customer: remembered phone + VIP status
  const [phone, setPhoneState] = useState(() => localStorage.getItem('vh_phone') || '');
  const [member, setMember] = useState(null); // {is_member,name,plan,expiry}
  // Admin
  const [adminToken, setAdminToken] = useState(() => sessionStorage.getItem('vh_admin') || '');

  const verify = useCallback(async (p) => {
    const r = await api.verifyMember(p);
    setMember(r.is_member ? r : null);
    localStorage.setItem('vh_phone', p);
    setPhoneState(p);
    return r;
  }, []);

  useEffect(() => { if (phone) api.verifyMember(phone).then((r) => setMember(r.is_member ? r : null)).catch(() => {}); }, []); // eslint-disable-line

  const rememberPhone = (p) => { localStorage.setItem('vh_phone', p); setPhoneState(p); };
  const forgetPhone = () => { localStorage.removeItem('vh_phone'); setPhoneState(''); setMember(null); };

  const adminLogin = async (u, p) => {
    const { token } = await api.admin().login(u, p);
    sessionStorage.setItem('vh_admin', token); setAdminToken(token);
  };
  const adminLogout = () => { sessionStorage.removeItem('vh_admin'); setAdminToken(''); };

  const value = useMemo(() => ({ phone, member, verify, rememberPhone, forgetPhone, adminToken, adminLogin, adminLogout }), [phone, member, adminToken, verify]); // eslint-disable-line
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
