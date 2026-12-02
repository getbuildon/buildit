-- La app ofrece Facturación y Miembro como roles de empresa, pero en algunas bases el tipo
-- quedó con los roles viejos (owner, admin, supervisor, operator). Solo se agregan los que
-- faltan: no se borra ni se cambia nada de lo que usa el tipo.
ALTER TYPE public.company_role ADD VALUE IF NOT EXISTS 'billing';
ALTER TYPE public.company_role ADD VALUE IF NOT EXISTS 'member';
