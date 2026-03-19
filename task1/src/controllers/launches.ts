import type { Request, Response } from "express";
import prisma from "../prisma";
import { AuthenticatedRequest } from "../middleware";

function computeStatus(launch: any, totalPurchased: number) {
  const now = new Date();
  if (totalPurchased >= Number(launch.totalSupply)) {
    return "SOLD_OUT";
  }
  if (now < new Date(launch.startsAt)) return "UPCOMING";
  if (now > new Date(launch.endsAt)) return "ENDED";
  return "ACTIVE";
}

async function getTotalPurchased(launchId: string) {
  const result = await prisma.purchase.aggregate({
    where: { launchId },
    _sum: { amount: true },
  });
  return Number(result._sum.amount || 0);
}

export async function createLaunch(req: AuthenticatedRequest, res: Response) {
  const {
    name,
    symbol,
    totalSupply,
    pricePerToken,
    startsAt,
    endsAt,
    maxPerWallet,
    description,
    tiers,
    vesting,
  } = req.body;

  if (
    !name || !symbol || !totalSupply || !pricePerToken || !startsAt || !endsAt || !maxPerWallet || !description
  ) {
    return res.status(400).json({ error: "Missing fields" });
  }
  try {
    const launchData: any = {
      name,
      symbol,
      totalSupply: Number(totalSupply),
      pricePerToken: pricePerToken.toString(),
      startsAt: new Date(startsAt),
      endsAt: new Date(endsAt),
      maxPerWallet: maxPerWallet.toString(),
      description,
      creatorId: req.userId!,
      tiers: tiers
        ? {
          create: tiers.map((t: any) => ({
            minAmount: t.minAmount.toString(),
            maxAmount: t.maxAmount.toString(),
            pricePerToken: t.pricePerToken.toString(),
          })),
        }
        : undefined,
      vesting: vesting
        ? { create: { cliffDays: vesting.cliffDays, vestingDays: vesting.vestingDays, tgePercent: vesting.tgePercent } }
        : undefined,
    };

    const created = await prisma.launch.create({
      data: launchData,
      include: { tiers: true, vesting: true },
    });
    const status = computeStatus(created, 0);
    res.status(201).json({ ...created, status });
  } catch (e: any) {
    console.error(e);
    res.status(500).json({ error: "Failed to create launch" });
  }
}

export async function listLaunches(req: Request, res: Response) {
  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 10);
  const statusFilter = req.query.status as string | undefined;
  const skip = (page - 1) * limit;
  try {
    const launches = await prisma.launch.findMany({
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
    });
    const total = await prisma.launch.count();
    const decorated = [];
    for (const l of launches) {
      const purchased = await getTotalPurchased(l.id);
      const status = computeStatus(l, purchased);
      decorated.push({ ...l, status });
    }
    let filtered = decorated;
    if (statusFilter) {
      filtered = decorated.filter((l) => l.status === statusFilter);
    }
    res.status(200).json({ launches: filtered, total, page, limit });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Unable to list launches" });
  }
}

export async function getLaunch(req: Request, res: Response) {
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({ error: "Launch id is required" })
  }
  try {
    const launch = await prisma.launch.findUnique({
      where: { id },
      include: { tiers: true, vesting: true },
    });
    if (!launch) return res.status(404).json({ error: "Launch not found" });
    const purchased = await getTotalPurchased(id);
    const status = computeStatus(launch, purchased);
    res.status(200).json({ ...launch, status });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to fetch launch" });
  }
}

export async function updateLaunch(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({ error: "Id is required" })
  }
  const data: any = {};
  const fields = [
    "name",
    "symbol",
    "totalSupply",
    "pricePerToken",
    "startsAt",
    "endsAt",
    "maxPerWallet",
    "description",
  ];
  for (const f of fields) {
    if (req.body[f] !== undefined) data[f] = req.body[f];
  }
  try {
    const updated = await prisma.launch.update({
      where: { id },
      data,
      include: { tiers: true, vesting: true },
    });
    const purchased = await getTotalPurchased(id);
    const status = computeStatus(updated, purchased);
    res.status(200).json({ ...updated, status });
  } catch (e: any) {
    console.error(e);
    if (e.code === "P2025") {
      return res.status(404).json({ error: "Launch not found" });
    }
    res.status(500).json({ error: "Failed to update launch" });
  }
}

export async function addWhitelist(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  const { addresses } = req.body;
  if (!id) {
    return res.status(400).json({ error: "Id is required" })
  }

  if (!Array.isArray(addresses)) {
    return res.status(400).json({ error: "addresses must be array" });
  }
  try {
    const existing = await prisma.launchWhitelist.findMany({ where: { launchId: id } });
    const existSet = new Set(existing.map((w: any) => w.address));
    let added = 0;
    for (const addr of addresses) {
      if (!existSet.has(addr)) {
        await prisma.launchWhitelist.create({ data: { launchId: id, address: addr } });
        added++;
      }
    }
    const total = await prisma.launchWhitelist.count({ where: { launchId: id } });
    res.status(200).json({ added, total });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to add whitelist" });
  }
}

export async function getWhitelist(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({ error: "id is required" })
  }
  try {
    const list = await prisma.launchWhitelist.findMany({ where: { launchId: id } });
    res.status(200).json({ addresses: list.map((w: any) => w.address), total: list.length });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to fetch whitelist" });
  }
}

export async function removeWhitelist(req: AuthenticatedRequest, res: Response) {
  const { id, address } = req.params;
  if (!id || !address) {
    return res.status(400).json({ error: "id and address are required" })
  }
  try {
    const deleted = await prisma.launchWhitelist.deleteMany({ where: { launchId: id, address } });
    if (deleted.count === 0) return res.status(404).json({ removed: false });
    res.status(200).json({ removed: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to remove whitelist" });
  }
}

export async function createReferral(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({ error: "Id is required" })
  }

  const { code, discountPercent, maxUses } = req.body;
  if (!code || discountPercent == null || maxUses == null) {
    return res.status(400).json({ error: "Missing fields" });
  }
  try {
    const exists = await prisma.launchReferral.findUnique({ where: { launchId_code: { launchId: id, code } } });
    if (exists) return res.status(409).json({ error: "duplicate code for this launch" });
    const created = await prisma.launchReferral.create({
      data: { launchId: id, code, discountPercent, maxUses },
    });
    res.status(201).json({
      id: created.id,
      code: created.code,
      discountPercent: created.discountPercent,
      maxUses: created.maxUses,
      usedCount: created.usedCount,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to create referral" });
  }
}

export async function listReferrals(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({ error: "Id is required" })
  }

  try {
    const list = await prisma.launchReferral.findMany({ where: { launchId: id } });
    res.status(200).json({
      referrals: list.map((r: any) => ({
        id: r.id,
        code: r.code,
        discountPercent: r.discountPercent,
        maxUses: r.maxUses,
        usedCount: r.usedCount,
      }))
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to list referrals" });
  }
}

export async function purchaseTokens(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  const { walletAddress, amount, txSignature, referralCode } = req.body;
  if (!id) {
    return res.status(400).json({ error: "Id is required" })
  }

  if (!walletAddress || amount == null || !txSignature) {
    return res.status(400).json({ error: "Missing fields" });
  }
  const launch = await prisma.launch.findUnique({
    where: { id },
    include: { tiers: true, whitelist: true },
  });
  if (!launch) return res.status(404).json({ error: "launch not found" });

  const purchased = await getTotalPurchased(id);
  const status = computeStatus(launch, purchased);
  if (status !== "ACTIVE") {
    return res.status(400).json({ error: "launch not ACTIVE" });
  }
  if (launch.whitelist.length > 0) {
    const has = launch.whitelist.some((w: any) => w.address === walletAddress);
    if (!has) return res.status(400).json({ error: "not whitelisted" });
  }
  const userPurchases = await prisma.purchase.aggregate({
    where: { launchId: id, userId: req.userId! },
    _sum: { amount: true },
  });
  const already = Number(userPurchases._sum?.amount || 0);
  if (already + Number(amount) > Number(launch.maxPerWallet)) {
    return res.status(400).json({ error: "exceeds maxPerWallet" });
  }
  if (purchased + Number(amount) > Number(launch.totalSupply)) {
    return res.status(400).json({ error: "exceeds totalSupply" });
  }

  const existingTx = await prisma.purchase.findUnique({ where: { txSignature } });
  if (existingTx) return res.status(400).json({ error: "duplicate txSignature" });

  let referralId: string | undefined;
  let discount = 0;
  if (referralCode) {
    const ref = await prisma.launchReferral.findFirst({ where: { launchId: id, code: referralCode } });
    if (!ref) return res.status(400).json({ error: "invalid referral" });
    if (ref.usedCount >= ref.maxUses) return res.status(400).json({ error: "referral exhausted" });
    referralId = ref.id;
    discount = ref.discountPercent;
  }
  const amt = Number(amount);
  let cost = 0;
  if (launch.tiers && launch.tiers.length > 0) {
    const tiers = [...launch.tiers].sort((a, b) => Number(a.minAmount) - Number(b.minAmount));
    let remaining = amt;
    for (const t of tiers) {
      const cap = Number(t.maxAmount) - Number(t.minAmount);
      if (cap <= 0) continue;
      const take = Math.min(remaining, cap);
      cost += take * Number(t.pricePerToken);
      remaining -= take;
      if (remaining <= 0) break;
    }
    if (remaining > 0) {
      cost += remaining * Number(launch.pricePerToken);
    }
  } else {
    cost = amt * Number(launch.pricePerToken);
  }
  if (discount) {
    cost = cost * (1 - discount / 100);
  }

  try {
    const purchase = await prisma.purchase.create({
      data: {
        launchId: id,
        userId: req.userId!,
        walletAddress,
        amount: amt.toString(),
        totalCost: cost.toString(),
        txSignature,
        referralId: referralId ?? null,
      },
    });
    if (referralId) {
      await prisma.launchReferral.update({
        where: { id: referralId },
        data: { usedCount: { increment: 1 } },
      });
    }
    res.status(201).json(purchase);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "purchase failed" });
  }
}

export async function listPurchases(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({ error: "id is required" })
  }
  try {
    const launch = await prisma.launch.findUnique({ where: { id } });
    if (!launch) return res.status(404).json({ error: "launch not found" });
    let where: any = { launchId: id };
    if (launch.creatorId !== req.userId) {
      where.userId = req.userId;
    }
    const purchases = await prisma.purchase.findMany({ where });
    const total = purchases.length;
    res.status(200).json({ purchases, total });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "failed to list purchases" });
  }
}

export async function vestingInfo(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  const walletAddress = req.query.walletAddress as string;
  if (!id) {
    return res.status(400).json({ error: "Id is required" })
  }

  if (!walletAddress) {
    return res.status(400).json({ error: "missing walletAddress" });
  }
  try {
    const launch = await prisma.launch.findUnique({
      where: { id },
      include: { vesting: true },
    });
    if (!launch) return res.status(404).json({ error: "launch not found" });
    const purchases = await prisma.purchase.findMany({
      where: { launchId: id, walletAddress },
    });
    const totalPurchased = purchases.reduce(
      (sum: number, p: any) =>
        sum + Number(p.amount),
      0,
    );
    if (!launch.vesting) {
      return res.status(200).json({
        totalPurchased,
        tgeAmount: totalPurchased,
        cliffEndsAt: null,
        vestedAmount: totalPurchased,
        lockedAmount: 0,
        claimableAmount: totalPurchased,
      });
    }
    const { cliffDays, vestingDays, tgePercent } = launch.vesting;
    const tgeAmount = Math.floor((totalPurchased * tgePercent) / 100);
    const cliffEndsAt = new Date(launch.startsAt);
    cliffEndsAt.setDate(cliffEndsAt.getDate() + cliffDays);
    const now = new Date();
    let vestedAmount = 0;
    if (now > cliffEndsAt) {
      const daysSince = Math.min(
        vestingDays,
        (now.getTime() - cliffEndsAt.getTime()) / (1000 * 60 * 60 * 24)
      );
      vestedAmount = Math.floor(((totalPurchased - tgeAmount) * (daysSince / vestingDays)) || 0);
    }
    const lockedAmount = totalPurchased - tgeAmount - vestedAmount;
    const claimableAmount = tgeAmount + vestedAmount;
    res.status(200).json({ totalPurchased, tgeAmount, cliffEndsAt, vestedAmount, lockedAmount, claimableAmount });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "failed to calculate vesting" });
  }
}
