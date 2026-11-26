
import {
    loginUser,
    getDashboardPath
} from "./auth-service.js";


const loginForm = document.getElementById("loginForm");

const emailInput = document.getElementById("email");

const passwordInput = document.getElementById("password");

const loginButton = document.getElementById("loginButton");

const message = document.getElementById("message");


loginForm.addEventListener("submit", async (event) => {

    event.preventDefault();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    message.textContent = "";
    message.className = "";

    loginButton.disabled = true;
    loginButton.textContent = "Logging in...";

    try {

        const result = await loginUser(email, password);

        const dashboardPath = getDashboardPath(result.role);

        if (!dashboardPath) {
            throw new Error("No dashboard assigned to this role.");
        }

        message.textContent =
            `Login successful! Welcome, ${result.role}.`;

        message.className = "success";

        window.location.href = dashboardPath;

    } catch (error) {

        console.error(error);

        let errorMessage = "Login failed. Please try again.";

        if (error.code === "auth/invalid-credential") {
            errorMessage = "Incorrect email or password.";
        }

        if (error.code === "auth/invalid-email") {
            errorMessage = "Please enter a valid email address.";
        }

        if (error.message === "Staff record not found.") {
            errorMessage = "Your staff account was not found.";
        }

        if (error.message === "Unauthorized user role.") {
            errorMessage = "Your account does not have an authorized role.";
        }

        if (error.message === "Your account is inactive.") {
            errorMessage = "Your account is currently inactive.";
        }

        message.textContent = errorMessage;
        message.className = "error";

        loginButton.disabled = false;
        loginButton.textContent = "Login";

    }

});
