// Field Scout settings.
// ownerEmail is optional: the Firestore rules decide who the owner is.

export default {
  ownerEmail: "",

  firebase: {
    apiKey: "AIzaSyB7dg1MLn4ro1uIbm4VVbW3GJX5JTYvKA0",
    authDomain: "hoverview-5cae5.firebaseapp.com",
    projectId: "hoverview-5cae5",
    storageBucket: "hoverview-5cae5.firebasestorage.app",
    messagingSenderId: "433943519352",
    appId: "1:433943519352:web:8eca5ab7ae54f49ac68d8d"
  },

  // Where the map opens before you have any fields (SE North Dakota).
  startView: { lat: 46.27, lng: -96.85, zoom: 9 }
};
