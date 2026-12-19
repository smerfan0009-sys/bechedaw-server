import { ObjectId } from "mongodb";
import { connectDB } from "../../config/db.js";

export interface UpdateProfileInput {
  name: string;
  phone: string;
  address: string;
  image: string;
}

function getUserFilter(userId: string) {
  if (!ObjectId.isValid(userId)) {
    return { id: userId };
  }

  return {
    $or: [{ _id: new ObjectId(userId) }, { id: userId }],
  };
}

export async function getUserProfile(userId: string) {
  const db = await connectDB();
  const users = db.collection("user");

  return users.findOne(getUserFilter(userId), {
    projection: {
      email: 1,
      name: 1,
      image: 1,
      phone: 1,
      address: 1,
      role: 1,
      sellerStatus: 1,
      isBanned: 1,
      createdAt: 1,
      updatedAt: 1,
    },
  });
}

export async function updateUserProfile(
  userId: string,
  input: UpdateProfileInput,
) {
  const db = await connectDB();
  const users = db.collection("user");

  const result = await users.updateOne(getUserFilter(userId), {
    $set: {
      name: input.name,
      phone: input.phone,
      address: input.address,
      image: input.image,
      updatedAt: new Date(),
    },
  });

  if (result.matchedCount === 0) {
    return null;
  }

  return getUserProfile(userId);
}
