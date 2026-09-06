-- =============================================================
-- Queen Egypt — track_guest_order() gains set_selections
-- =============================================================
-- Same recurring gap as 20260913000000: track_guest_order() was written
-- before order_items.set_selections existed and never picked it up. Same
-- function, same signature, same security behavior — only the
-- order_items JSON gains the field, exactly like that earlier fix did for
-- size_label/color_label.
-- =============================================================

create or replace function track_guest_order(p_order_number text, p_email text)
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_order        orders%rowtype;
  v_email        text := nullif(btrim(lower(coalesce(p_email, ''))), '');
  v_order_number text := nullif(btrim(coalesce(p_order_number, '')), '');
begin
  if v_email is null or v_order_number is null then
    raise exception '%', jsonb_build_object('reason', 'order_not_found')::text;
  end if;

  select * into v_order from orders
  where order_number = v_order_number
    and user_id is null
    and lower(customer_email) = v_email;

  if not found then
    raise exception '%', jsonb_build_object('reason', 'order_not_found')::text;
  end if;

  return jsonb_build_object(
    'id', v_order.id, 'order_number', v_order.order_number, 'status', v_order.status,
    'payment_status', v_order.payment_status, 'payment_method', v_order.payment_method,
    'subtotal', v_order.subtotal, 'shipping_fee', v_order.shipping_fee, 'total', v_order.total,
    'currency', v_order.currency, 'customer_name', v_order.customer_name,
    'customer_email', v_order.customer_email, 'customer_phone', v_order.customer_phone,
    'shipping_address', v_order.shipping_address, 'notes', v_order.notes,
    'created_at', v_order.created_at, 'updated_at', v_order.updated_at,
    'order_items', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', id, 'product_id', product_id, 'product_name_en', product_name_en,
          'product_name_ar', product_name_ar, 'product_slug', product_slug,
          'product_image', product_image, 'unit_price', unit_price,
          'quantity', quantity, 'subtotal', subtotal,
          'size_label', size_label, 'color_label', color_label, 'set_selections', set_selections
        ) order by created_at
      ), '[]'::jsonb)
      from order_items where order_id = v_order.id
    ),
    'order_status_history', (
      select coalesce(jsonb_agg(
        jsonb_build_object('id', id, 'status', status, 'created_at', created_at) order by created_at
      ), '[]'::jsonb)
      from order_status_history where order_id = v_order.id
    )
  );
end;
$$;
