import { ObjectId } from "mongodb";
import { connectDB } from "../../config/db.js";

const getUserFilter = (userId: string) => {
  if (ObjectId.isValid(userId)) {
    return {
      $or: [{ _id: new ObjectId(userId) }, { id: userId }],
    };
  }

  return { id: userId };
};

const profileProjection = {
  email: 1,
  name: 1,
  image: 1,
  phone: 1,
  address: 1,
  role: 1,
  sellerStatus: 1,
  isBanned: 1,
  emailVerified: 1,
  createdAt: 1,
  updatedAt: 1,
};

export async function getUserProfile(userId: string) {
  const db = await connectDB();

  return db
    .collection("user")
    .findOne(getUserFilter(userId), { projection: profileProjection });
}

export async function updateUserProfile(
  userId: string,
  input: {
    name: string;
    phone: string;
    address: string;
    image: string;
  },
) {
  const db = await connectDB();
  const user = db.collection("user");

  const result = await user.updateOne(getUserFilter(userId), {
    $set: {
      name: input.name,
      phone: input.phone,
      address: input.address,
      image: input.image,
      updatedAt: new Date(),
    },
  });

  if (!result.matchedCount) return null;

  return getUserProfile(userId);
}
