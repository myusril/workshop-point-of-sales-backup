import React from "react";
import { View } from "react-native";
import { DarkTheme, DefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useTheme } from "../theme/ThemeProvider";
import { Spinner } from "../components/ui/Spinner";
import { useAuth } from "../auth/AuthContext";
import { LoginScreen } from "../screens/LoginScreen";
import { AppShell } from "./AppShell";
import { KasirScreen } from "../screens/KasirScreen";
import { ReceiptScreen } from "../screens/ReceiptScreen";
import { VehicleDetailScreen } from "../screens/VehicleDetailScreen";
import { CustomerFormScreen } from "../screens/CustomerFormScreen";
import { VehicleFormScreen } from "../screens/VehicleFormScreen";
import { TransactionDetailScreen } from "../screens/TransactionDetailScreen";
import { PrinterScreen } from "../screens/PrinterScreen";
import { ChangePasswordScreen } from "../screens/ChangePasswordScreen";
import { useWorkshopPaperSize } from "../printer/useWorkshopPaperSize";
import type { RootStackParamList } from "./types";

const Stack = createNativeStackNavigator<RootStackParamList>();

function PaperSizeSync() {
  useWorkshopPaperSize();
  return null;
}

export function RootNavigator() {
  const { colors, isDark } = useTheme();
  const { status } = useAuth();

  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme : DefaultTheme).colors,
      primary: colors.accent,
      background: colors.bg,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.accent,
    },
  };

  if (status === "loading") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg }}>
        <Spinner color={colors.accent} />
      </View>
    );
  }

  return (
    <>
      {status === "authenticated" ? <PaperSizeSync /> : null}
      <NavigationContainer theme={navTheme}>
        <Stack.Navigator
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
            animation: "slide_from_right",
          }}
        >
          {status === "authenticated" ? (
            <>
              <Stack.Screen name="Main" component={AppShell} />
              <Stack.Screen name="Kasir" component={KasirScreen} />
              <Stack.Screen name="Receipt" component={ReceiptScreen} />
              <Stack.Screen name="VehicleDetail" component={VehicleDetailScreen} />
              <Stack.Screen name="CustomerForm" component={CustomerFormScreen} />
              <Stack.Screen name="VehicleForm" component={VehicleFormScreen} />
              <Stack.Screen name="TransactionDetail" component={TransactionDetailScreen} />
              <Stack.Screen name="Printer" component={PrinterScreen} />
              <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
            </>
          ) : (
            <Stack.Screen name="Login" component={LoginScreen} options={{ animation: "fade" }} />
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </>
  );
}
