# Aurelia Dine

A luxury dine-in restaurant web application built with **HTML, CSS, and vanilla JavaScript**. Guests can choose a table, customize Half/Full plates with add-ons, apply promo codes, play mini-games while waiting, track order status, call a waiter, view itemized bills with 5% GST, and leave star-rated feedback. Staff get a password-protected **Manager Studio** to manage restaurant settings, live tables, Today's Special, order timelines, and the menu.


## Features

### Guest View
- **Table Selection:** Interactive grid of tables (configurable from Manager Studio).
- **Menu & Customization:** Search dishes, filter by *Pure Veg*, *Bestsellers*, *Spicy*, or *Under ₹200*, choose Half or Full plates, add extras, and add a chef's note.
- **Today's Special:** Highlighted dish section toggled and edited by the manager.
- **Promo Codes:** Built-in discount support (such as `AURELIA10` for 10% off) with automatic GST recalculation.
- **Play Games (while waiting):**
  - Tic-Tac-Toe
  - Falling Fruits
  - 20% Spin Wheel
  - Food Memory Match
- **Order Status:** Live timeline showing *Order Received → Preparing → Ready → Served* with manager notes.
- **Call Waiter:** One-tap requests for *Water*, *Cutlery*, *Tissue*, or *Help*, plus direct support phone link.
- **Pay Bill:** Itemized bill table with subtotal, 5% GST, total, payment mode selection (*UPI / QR*, *Card Machine*, *Cash*), and a **Done** button that alerts the manager.
- **Feedback:** Star ratings for Food, Service, and Cleanliness, optional comment box, and a Thank You screen with session restart.

### Manager Studio
- **Password-Protected Access:** Locked behind a PIN modal stored in `localStorage` (`aureliaManagerPin`). Default PIN is **`1234`**, which can be updated inside **Restaurant Settings**.
- **Restaurant Settings:** Update restaurant name, support phone, total table count, enabled payment modes, and manager password.
- **Today's Special & Full Menu:** Toggle Today's Special, add/edit/delete dishes, manage prices/prep time/add-ons, and toggle stock status.
- **Live Tables & Order Timeline:** View free, occupied, waiter-calling, and billing tables, reset tables, and update a guest's order stage and note.
- **End of Day Summary:** Tracks sales, order count, average ratings, guest comments, and supports report export.

## Project Structure

```text
aurelia-dine/
├── index.html   # Guest View & Manager Studio markup
├── style.css    # Dark luxury theme, responsive layout, animations
├── app.js       # State management, cart/GST/promo logic, Manager Studio & PIN gate
└── games.js     # Built-in mini-games (Tic-Tac-Toe, Falling Fruits, Spin Wheel, Memory Match)
