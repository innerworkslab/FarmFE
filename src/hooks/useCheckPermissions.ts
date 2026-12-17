import { useMemo } from "react";
import { useAppSelector } from "@/redux/hook";

export const useCheckPermission = (permission: string): boolean => {
  const permissions = useAppSelector((state) => state.auth.permissions);

  return useMemo(() => permissions?.includes(permission) ?? false, [permissions, permission]);
};
