const express = require("express");
const cors = require("cors");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const admin = require("firebase-admin");
require("dotenv").config();
const app = express();
const port = process.env.PORT || 3000;

var serviceAccount = require("./admin_key.json");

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

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const verifyFirebaseToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res
      .status(401)
      .json({ message: "Unauthorized: Not token Provided" });
  }

  const idToken = authHeader.split(" ")[1];

  try {
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    req.user = decodedToken;
    next();
  } catch (error) {
    return res
      .status(401)
      .json({ message: "Unauthorized: Not token Provided" });
  }
};

async function run() {
  try {
    const bookCollection = client.db("LMS").collection("library_db");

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

    const borrowedCollection = client.db("LMS").collection("borrowed_books");

    app.post("/borrow", async (req, res) => {
      try {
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
      } catch (error) {
        console.error("Borrow Error:", error);
        res
          .status(500)
          .json({ success: false, message: "Internal server error" });
      }
    });

    app.get("/borrowed-books", verifyFirebaseToken, async (req, res) => {
      try {
        const userEmail = req.user.email;
        const result = await borrowedCollection
          .find({ userEmail })
          .sort({ borrowedAt: -1 })
          .toArray();
        res.send(result);
      } catch (err) {
        console.error("Error fetching borrowed books:", err);
        res.status(500).send({ message: "Internal server error" });
      }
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

    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.get("/", verifyFirebaseToken, async (req, res) => {
  console.log(req.user);

  res.send("Server Running....Assignment 11");
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
