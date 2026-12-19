import { ObjectId } from "mongodb";
import { connectDB } from "../../config/db.js";

export interface UpdateProfileInput {
  name: string;
  phone: string;
  image: string;
}

function getUserFilter(userId: string) {
  return ObjectId.isValid(userId)
    ? {
        $or: [{ _id: new ObjectId(userId) }, { id: userId }],
      }
    : {
        $or: [{ id: userId }, { _id: userId as unknown as ObjectId }],
      };
}

export async function getUserProfile(userId: string) {
  const db = await connectDB();

  return db.collection("users").findOne(getUserFilter(userId), {
    projection: {
      email: 1,
      name: 1,
      image: 1,
      phone: 1,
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
  const users = db.collection("users");

  const result = await users.updateOne(getUserFilter(userId), {
    $set: {
      name: input.name,
      phone: input.phone,
      image: input.image,
      updatedAt: new Date(),
    },
  });

  if (result.matchedCount === 0) {
    return null;
  }

  return getUserProfile(userId);
}
