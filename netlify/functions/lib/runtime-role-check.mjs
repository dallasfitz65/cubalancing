export const runtimeRole='abacus_runtime';

export async function checkRuntimeRole(client){
 const {rows:[role]}=await client.query(`
  SELECT r.rolname AS role,
   session_user = current_user AND r.rolcanlogin AND NOT (
    r.rolsuper OR r.rolbypassrls OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolinherit
    OR EXISTS (SELECT 1 FROM pg_auth_members m WHERE m.member=r.oid)
    OR has_schema_privilege(r.oid,'public','CREATE')
    OR has_database_privilege(r.oid,current_database(),'CREATE')
    OR EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relowner=r.oid)
   ) AS restricted
  FROM pg_roles r WHERE r.rolname=current_user`);
 if(role?.role!==runtimeRole||!role.restricted)throw Error('Database login is not the dedicated, non-owner runtime role');
}
