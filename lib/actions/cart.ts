"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  buildWhatsAppLink,
  buildCartWhatsAppMessage,
  MAX_CART_ITEMS,
} from "@/lib/constants";
import { allowPublicWrite } from "../rate-limit-action";

// Callers still pass name/slug/price, but they are ignored: this action is a
// public endpoint, so anything the client sends about price or name is untrusted.
interface CartWhatsAppItem {
  productId: string;
  name: string;
  slug: string;
  price: number;
  quantity: number;
}

const requestSchema = z
  .array(
    z.object({
      productId: z.string().min(1).max(64),
      quantity: z.coerce.number().int().min(1).max(99),
    }),
  )
  .min(1)
  .max(MAX_CART_ITEMS);

export async function logCartWhatsAppOrder(items: CartWhatsAppItem[]) {
  const parsed = requestSchema.safeParse(items);
  if (!parsed.success) return { url: null };

  // Merge duplicate product ids so one product cannot appear twice.
  const quantities = new Map<string, number>();
  for (const { productId, quantity } of parsed.data) {
    quantities.set(
      productId,
      Math.min(99, (quantities.get(productId) ?? 0) + quantity),
    );
  }

  const products = await prisma.product.findMany({
    where: { id: { in: [...quantities.keys()] } },
    select: { id: true, slug: true, name: true, price: true },
  });

  const trusted = products
    .filter((p) => p.price !== null)
    .map((p) => ({
      productId: p.id,
      name: p.name,
      slug: p.slug,
      price: Number(p.price),
      quantity: quantities.get(p.id) ?? 1,
    }));

  if (!trusted.length) return { url: null };

  const message = buildCartWhatsAppMessage(trusted);
  const totalEstimate = trusted.reduce(
    (sum, i) => sum + i.price * i.quantity,
    0,
  );

  // Never let a logging failure block the customer from reaching WhatsApp,
  // so the link is still returned if the limiter or the write below fails.
  if (await allowPublicWrite("wa-cart")) {
    try {
      await prisma.whatsAppOrder.create({
        data: {
          message,
          source: "CART",
          status: "CLICKED",
          totalEstimate,
          items: {
            create: trusted.map((i) => ({
              productId: i.productId,
              quantity: i.quantity,
              priceAtOrder: i.price,
            })),
          },
        },
      });
    } catch (err) {
      console.error("Failed to log cart WhatsApp order", err);
    }
  }

  return { url: buildWhatsAppLink(message) };
}
