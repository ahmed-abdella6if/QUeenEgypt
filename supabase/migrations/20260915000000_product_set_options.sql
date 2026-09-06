-- =============================================================
-- Queen Egypt — Selectable size options per set piece
-- =============================================================
-- product_set_items (added in 20260914000000) was purely descriptive —
-- one bilingual text line per piece, no customer interaction. This adds
-- the ability for a piece to offer several size OPTIONS the customer must
-- pick between (e.g. the set's pot comes in 20/22/24/28 and the customer
-- picks exactly one) while everything else about a set stays the same as
-- before: one product, one price, one whole-box stock count. A chosen
-- option is a fulfillment/packing detail, not a price or stock variant —
-- it never changes what the set costs or decrements anything on its own
-- (unlike product_sizes, which IS the price/stock authority once present).
--
-- A piece with zero rows here keeps behaving exactly as it does today
-- (plain text, no picker). A piece with option rows becomes a required
-- single-choice picker on Product Details.
-- =============================================================

create table if not exists product_set_item_options (
  id          uuid primary key default gen_random_uuid(),
  set_item_id uuid not null references product_set_items (id) on delete cascade,
  label       text not null,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  constraint product_set_item_options_label_not_blank check (btrim(label) <> ''),
  constraint product_set_item_options_sort_order_non_negative check (sort_order >= 0)
);

create index if not exists idx_product_set_item_options_set_item_id on product_set_item_options (set_item_id);
create unique index if not exists uq_product_set_item_options_item_sort on product_set_item_options (set_item_id, sort_order);

alter table product_set_item_options enable row level security;

drop policy if exists "Public can read set item options of active products" on product_set_item_options;
create policy "Public can read set item options of active products"
  on product_set_item_options for select
  using (
    exists (
      select 1 from product_set_items si
      join products p on p.id = si.product_id
      where si.id = product_set_item_options.set_item_id and p.is_active = true
    )
  );

drop policy if exists "Admins can read all set item options" on product_set_item_options;
create policy "Admins can read all set item options" on product_set_item_options for select using (is_admin());

drop policy if exists "Admins can insert set item options" on product_set_item_options;
create policy "Admins can insert set item options" on product_set_item_options for insert with check (is_admin());

drop policy if exists "Admins can update set item options" on product_set_item_options;
create policy "Admins can update set item options" on product_set_item_options for update using (is_admin()) with check (is_admin());

drop policy if exists "Admins can delete set item options" on product_set_item_options;
create policy "Admins can delete set item options" on product_set_item_options for delete using (is_admin());

-- =================================================================
-- order_items — snapshot of whatever the customer picked per piece.
-- =================================================================
-- Same snapshot philosophy as size_label/color_label: frozen text captured
-- at order time, not a live join — the order still reads correctly even if
-- the piece/option is later renamed or deleted. A jsonb array (not more
-- relational columns) because this is genuinely one-order_item-to-many
-- selections, one entry per multi-option piece in the set:
--   [{ "item_label_en": "...", "item_label_ar": "...", "option_label": "24" }, ...]
alter table order_items add column if not exists set_selections jsonb;

-- =================================================================
-- create_order() — resolve and record set-piece selections.
-- =================================================================
-- Same signature as the existing function (p_items, p_customer, p_lang) —
-- a body-only change, no drop needed. Selections are resolved from
-- item_id/option_id pairs looked up server-side (never trusting
-- client-supplied label text for what becomes a permanent order record —
-- the same rule size_id/color_id already follow). Deliberately lenient
-- about completeness: a piece with options that the customer never picked
-- (shouldn't happen — Product Details always defaults to the first
-- option) is simply omitted rather than rejecting the whole order, since
-- this is a packing convenience, not something that affects price or
-- stock correctness.
create or replace function create_order(p_items jsonb, p_customer jsonb, p_lang text default 'en')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id             uuid := auth.uid();
  v_auth_email          text := auth.jwt() ->> 'email';
  v_order_email         text;
  v_lang                text := case when p_lang in ('en', 'ar') then p_lang else 'en' end;
  v_item                jsonb;
  v_product             products%rowtype;
  v_size                product_sizes%rowtype;
  v_has_sizes           boolean;
  v_size_id             uuid;
  v_size_label          text;
  v_color_id            uuid;
  v_color_label         text;
  v_quantity            integer;
  v_unit_price          numeric(10, 2);
  v_line_subtotal       numeric(10, 2);
  v_subtotal            numeric(10, 2) := 0;
  v_shipping_fee        numeric(10, 2) := 0;
  v_total               numeric(10, 2);
  v_order_id            uuid;
  v_order_number        text;
  v_customer_name       text;
  v_seen_keys           text[] := '{}';
  v_dedup_key           text;
  v_product_id          uuid;
  v_set_selections_in   jsonb;
  v_selection           jsonb;
  v_set_item_id         uuid;
  v_option_id           uuid;
  v_set_item_label_en   text;
  v_set_item_label_ar   text;
  v_option_label        text;
  v_set_selections      jsonb;
begin
  if v_user_id is not null then
    if v_auth_email is null or btrim(v_auth_email) = '' then
      raise exception '%', jsonb_build_object('reason', 'not_authenticated')::text;
    end if;
    v_order_email := v_auth_email;
  else
    v_order_email := nullif(btrim(coalesce(p_customer ->> 'email', '')), '');
    if v_order_email is null or v_order_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      raise exception '%', jsonb_build_object('reason', 'invalid_customer_email')::text;
    end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception '%', jsonb_build_object('reason', 'empty_cart')::text;
  end if;

  if coalesce(btrim(p_customer ->> 'name'), '') = '' then
    raise exception '%', jsonb_build_object('reason', 'invalid_customer_name')::text;
  end if;
  if coalesce(btrim(p_customer ->> 'phone'), '') = '' then
    raise exception '%', jsonb_build_object('reason', 'invalid_customer_phone')::text;
  end if;
  if coalesce(btrim(p_customer ->> 'address'), '') = '' then
    raise exception '%', jsonb_build_object('reason', 'invalid_customer_address')::text;
  end if;
  if coalesce(btrim(p_customer ->> 'city'), '') = '' then
    raise exception '%', jsonb_build_object('reason', 'invalid_customer_city')::text;
  end if;

  v_customer_name := btrim(p_customer ->> 'name');
  v_order_number := 'QE-' || extract(year from now())::text || '-' || lpad(nextval('order_number_seq')::text, 6, '0');

  insert into orders (
    order_number, user_id, status, payment_status, payment_method,
    subtotal, shipping_fee, total, currency, lang,
    customer_name, customer_email, customer_phone, shipping_address, notes
  ) values (
    v_order_number, v_user_id, 'pending', 'pending', 'cash_on_delivery',
    0, v_shipping_fee, 0, 'EGP', v_lang,
    v_customer_name, v_order_email, btrim(p_customer ->> 'phone'),
    jsonb_build_object(
      'address', btrim(p_customer ->> 'address'),
      'city', btrim(p_customer ->> 'city'),
      'notes', nullif(btrim(coalesce(p_customer ->> 'notes', '')), '')
    ),
    nullif(btrim(coalesce(p_customer ->> 'notes', '')), '')
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := nullif(v_item ->> 'product_id', '')::uuid;
    if v_product_id is null then
      raise exception '%', jsonb_build_object('reason', 'invalid_product')::text;
    end if;

    v_size_id := nullif(v_item ->> 'size_id', '')::uuid;
    v_color_id := nullif(v_item ->> 'color_id', '')::uuid;

    -- Two lines for the same product in different sizes are legitimate,
    -- not a duplicate — so the same product_id alone is no longer enough
    -- to flag one.
    v_dedup_key := v_product_id::text || ':' || coalesce(v_size_id::text, 'none');
    if v_dedup_key = any (v_seen_keys) then
      raise exception '%', jsonb_build_object('reason', 'duplicate_product', 'product_id', v_product_id)::text;
    end if;
    v_seen_keys := array_append(v_seen_keys, v_dedup_key);

    v_quantity := (v_item ->> 'quantity')::integer;
    if v_quantity is null or v_quantity <= 0 then
      raise exception '%', jsonb_build_object('reason', 'invalid_quantity', 'product_id', v_product_id)::text;
    end if;

    -- Row lock: two customers racing for the last unit of the same product
    -- serialize here, so stock can never go negative under concurrency.
    select * into v_product from products where id = v_product_id for update;

    if not found then
      raise exception '%', jsonb_build_object('reason', 'product_not_found', 'product_id', v_product_id)::text;
    end if;

    if not v_product.is_active then
      raise exception '%', jsonb_build_object('reason', 'product_inactive', 'product_id', v_product_id)::text;
    end if;

    select exists (select 1 from product_sizes where product_id = v_product.id) into v_has_sizes;
    v_size_label := null;
    v_color_label := null;

    if v_has_sizes then
      if v_size_id is null then
        raise exception '%', jsonb_build_object('reason', 'size_required', 'product_id', v_product_id)::text;
      end if;

      select * into v_size from product_sizes where id = v_size_id and product_id = v_product.id for update;
      if not found then
        raise exception '%', jsonb_build_object('reason', 'size_not_found', 'product_id', v_product_id)::text;
      end if;

      if v_size.stock < v_quantity then
        raise exception '%', jsonb_build_object(
          'reason', 'insufficient_stock', 'product_id', v_product_id, 'size_id', v_size_id, 'available', v_size.stock
        )::text;
      end if;

      v_unit_price := coalesce(v_size.sale_price, v_size.price);
      v_size_label := v_size.label;
    else
      -- No size_id is expected or used here — a plain single-price
      -- product keeps working exactly as it always has.
      v_size_id := null;

      if v_product.stock < v_quantity then
        raise exception '%', jsonb_build_object(
          'reason', 'insufficient_stock', 'product_id', v_product_id, 'available', v_product.stock
        )::text;
      end if;

      v_unit_price := coalesce(v_product.sale_price, v_product.price);
    end if;

    if v_color_id is not null then
      select label into v_color_label from product_colors where id = v_color_id and product_id = v_product.id;
      if v_color_label is null then
        raise exception '%', jsonb_build_object('reason', 'color_not_found', 'product_id', v_product_id)::text;
      end if;
    end if;

    -- Resolve any per-piece size selections against THIS product's own
    -- pieces/options (never another product's) and snapshot their current
    -- label text — mirrors how size_label/color_label are resolved above,
    -- never trusted as raw text from the client.
    v_set_selections_in := coalesce(v_item -> 'set_selections', '[]'::jsonb);
    v_set_selections := '[]'::jsonb;

    if jsonb_typeof(v_set_selections_in) = 'array' then
      for v_selection in select * from jsonb_array_elements(v_set_selections_in)
      loop
        v_set_item_id := nullif(v_selection ->> 'item_id', '')::uuid;
        v_option_id := nullif(v_selection ->> 'option_id', '')::uuid;
        if v_set_item_id is null or v_option_id is null then
          continue;
        end if;

        select label_en, label_ar into v_set_item_label_en, v_set_item_label_ar
          from product_set_items where id = v_set_item_id and product_id = v_product.id;
        if v_set_item_label_en is null then
          raise exception '%', jsonb_build_object('reason', 'set_item_not_found', 'product_id', v_product_id)::text;
        end if;

        select label into v_option_label
          from product_set_item_options where id = v_option_id and set_item_id = v_set_item_id;
        if v_option_label is null then
          raise exception '%', jsonb_build_object('reason', 'set_option_not_found', 'product_id', v_product_id)::text;
        end if;

        v_set_selections := v_set_selections || jsonb_build_object(
          'item_label_en', v_set_item_label_en,
          'item_label_ar', v_set_item_label_ar,
          'option_label', v_option_label
        );
      end loop;
    end if;

    v_line_subtotal := v_unit_price * v_quantity;
    v_subtotal := v_subtotal + v_line_subtotal;

    insert into order_items (
      order_id, product_id, product_name_en, product_name_ar, product_slug,
      product_image, unit_price, quantity, subtotal,
      size_id, size_label, color_id, color_label, set_selections
    ) values (
      v_order_id, v_product.id, v_product.name_en, v_product.name_ar, v_product.slug,
      coalesce(
        (select image_url from product_images where product_id = v_product.id and color_id = v_color_id order by sort_order limit 1),
        (select image_url from product_images where product_id = v_product.id and color_id is null order by sort_order limit 1)
      ),
      v_unit_price, v_quantity, v_line_subtotal,
      v_size_id, v_size_label, v_color_id, v_color_label,
      case when jsonb_array_length(v_set_selections) = 0 then null else v_set_selections end
    );

    if v_has_sizes then
      update product_sizes set stock = stock - v_quantity where id = v_size_id;
    else
      update products set stock = stock - v_quantity where id = v_product.id;
    end if;
  end loop;

  v_total := v_subtotal + v_shipping_fee;

  update orders set subtotal = v_subtotal, total = v_total, updated_at = now() where id = v_order_id;

  insert into order_status_history (order_id, status, changed_by) values (v_order_id, 'pending', v_user_id);

  insert into order_notifications (order_id, type, recipient_email, subject, body)
  values (
    v_order_id, 'status_changed', v_order_email,
    case when v_lang = 'ar'
      then 'تم استلام طلبك ' || v_order_number
      else 'We''ve received your order ' || v_order_number
    end,
    case when v_lang = 'ar' then
      'مرحبًا ' || v_customer_name || E',\n\n' ||
      'تم استلام طلبك رقم ' || v_order_number || E' وهو الآن قيد المراجعة. سيتم التواصل معك لتأكيده. الدفع نقدًا عند الاستلام.\n\n' ||
      'شكرًا لتسوقك من كوين إيجيبت.'
    else
      'Hi ' || v_customer_name || E',\n\n' ||
      'We''ve received your order ' || v_order_number || E' and it''s now pending confirmation. We''ll be in touch shortly — payment is cash on delivery.\n\n' ||
      'Thank you for shopping with Queen Egypt.'
    end
  );

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'shipping_fee', v_shipping_fee,
    'total', v_total,
    'is_guest', v_user_id is null
  );
end;
$$;
