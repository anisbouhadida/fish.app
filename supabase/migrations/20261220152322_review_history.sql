SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.review_history()
  RETURNS TABLE (
    review_id      uuid,
    review_date    date,
    save_order     bigint,
    saved_at       timestamp with time zone,
    holding_id     uuid,
    name           text,
    category       text,
    currency       text,
    valuation_date date,
    amount         bigint,
    due            bigint
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select r.id, r.review_date, r.save_order, r.saved_at,
         i.holding_id, i.name, i.category, i.currency,
         i.valuation_date, i.amount, i.due
  from finance.reviews r
  join finance.review_items i on (r.owner_id, r.id) = (i.owner_id, i.review_id)
  order by r.review_date, r.save_order, i.holding_id
$function$;

REVOKE ALL ON FUNCTION "public"."review_history"() FROM PUBLIC, "anon", "service_role";

GRANT EXECUTE ON FUNCTION "public"."review_history"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."review_history"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."review_history"() TO "postgres";
