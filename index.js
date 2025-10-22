const express = require("express");
const cors = require("cors");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const admin = require("firebase-admin");
require("dotenv").config();
const app = express();
const port = process.env.PORT || 3000;

// var serviceAccount = require("./admin_key.json");

//middleware
app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASSWORD}@cluster0.evlryj7.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

// admin.initializeApp({
//   credential: admin.credential.cert(serviceAccount),
// });

// const verifyFirebaseToken = async (req, res, next) => {
//   const authHeader = req.headers.authorization;

//   if (!authHeader) {
//     return res
//       .status(401)
//       .json({ message: "Unauthorized: Not token Provided" });
//   }

//   const idToken = authHeader.split(" ")[1];

//   try {
//     const decodedToken = await admin.auth().verifyIdToken(idToken);
//     req.user = decodedToken;
//     next();
//   } catch (error) {
//     return res
//       .status(401)
//       .json({ message: "Unauthorized: Not token Provided" });
//   }
// };

async function run() {
  try {
    const bookCollection = client.db("LMS").collection("library_db");
    const borrowedCollection = client.db("LMS").collection("borrowed_books");

    app.get("/all-books", async (req, res) => {
      const result = await bookCollection.find().toArray();
      res.send(result);
    });

    app.get("/books/:category", async (req, res) => {
      const category = req.params.category;
      const result = await bookCollection
        .find({ category: { $regex: new RegExp(`^${category}$`, "i") } })
        .toArray();
      res.send(result);
    });

    app.put("/update-profile", async (req, res) => {
      const { userEmail, userName, image } = req.body;

      if (!userEmail) {
        return res
          .status(400)
          .json({ success: false, message: "User email is required" });
      }

      try {
        const result = await client
          .db("LMS")
          .collection("users")
          .updateOne(
            { email: userEmail },
            { $set: { name: userName, photoURL: image } },
            { upsert: true }
          );

        res.send({
          success: true,
          message: "Profile updated successfully",
          result,
        });
      } catch (err) {
        console.error(err);
        res.status(500).send({ success: false, message: "Server error" });
      }
    });

    app.post("/add-books", async (req, res) => {
      const newBook = req.body;
      const result = await bookCollection.insertOne(newBook);
      res.send(result);
    });

    app.get("/book/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const book = await bookCollection.findOne(query);
      res.send(book);
    });

    app.post("/borrow", async (req, res) => {
      const { bookId, userName, userEmail, returnDate } = req.body;

      // Find the book
      const book = await bookCollection.findOne({
        _id: new ObjectId(bookId),
      });
      if (!book) {
        return res
          .status(404)
          .json({ success: false, message: "Book not found" });
      }

      if (book.quantity <= 0) {
        return res
          .status(400)
          .json({ success: false, message: "Book is out of stock" });
      }

      // Save borrow record
      const borrowData = {
        bookId: new ObjectId(bookId),
        bookName: book.name,
        userName,
        userEmail,
        returnDate,
        category: book.category,
        image: book.image,
        borrowedAt: new Date(),
      };

      await borrowedCollection.insertOne(borrowData);

      // Decrement book quantity
      await bookCollection.updateOne(
        { _id: new ObjectId(bookId) },
        { $inc: { quantity: -1 } }
      );
      res.send({ success: true, message: "Book borrowed successfully" });
    });

    app.get("/borrowed-books", async (req, res) => {
      const userEmail = req.query.email;

      if (!userEmail) {
        return res.status(400).send({
          success: false,
          message: "Email parameter is required",
        });
      }

      const result = await borrowedCollection
        .find({ userEmail })
        .sort({ borrowedAt: -1 })
        .toArray();

      res.send({
        success: true,
        data: result,
      });
    });

    app.put("/update-book-data/:id", async (req, res) => {
      const data = req.body;
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const updatedDoc = {
        $set: data,
      };
      const result = await bookCollection.updateOne(query, updatedDoc);
      res.send(result);
    });

    app.delete("/return-book/:id", async (req, res) => {
      const borrowId = req.params.id;

      const borrowedRecord = await borrowedCollection.findOne({
        _id: new ObjectId(borrowId),
      });

      if (!borrowedRecord) {
        return res.send({
          success: false,
          message: "Borrowed book not found",
        });
      }

      await borrowedCollection.deleteOne({ _id: new ObjectId(borrowId) });

      await bookCollection.updateOne(
        { _id: new ObjectId(borrowedRecord.bookId) },
        { $inc: { quantity: 1 } }
      );

      res.send({
        success: true,
        message: "Book returned successfully",
      });
    });

    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.get("/", async (req, res) => {
  console.log(req.user);

  res.send("Server Running....Assignment 11");
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
