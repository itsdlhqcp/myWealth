import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "lucide-react";
import { serverApi } from "@/lib/server-api";
import { useToast } from "@/hooks/use-toast";
import { z } from "zod";

const formSchema = z.object({
  portfolioId: z.string(),
  instrumentKey: z.string().min(1, "Instrument is required"),
  symbol: z.string().min(1, "Symbol is required"),
  companyName: z.string().min(1, "Company name is required"),
  exchange: z.string().min(1, "Exchange is required"),
  quantity: z.string().min(1, "Quantity is required"),
  price: z.string().min(1, "Price is required"),
  priceCurrency: z.string().min(1, "Price currency is required"),
  tradeDate: z.string(),
  fees: z.string().optional(),
  feesCurrency: z.string().optional(),
  notes: z.string().optional(),
});

type FormData = z.infer<typeof formSchema>;

interface AddTransactionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  portfolioId: string;
  portfolioCurrency: string;
}

export function AddTransactionModal({ open, onOpenChange, portfolioId, portfolioCurrency }: AddTransactionModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedInstrument, setSelectedInstrument] = useState<any>(null);
  const [tradeType, setTradeType] = useState<"BUY" | "SELL">("BUY");
  const [exchangeRate, setExchangeRate] = useState("1.00");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      portfolioId,
      instrumentKey: "",
      symbol: "",
      companyName: "",
      exchange: "",
      quantity: "",
      price: "",
      priceCurrency: portfolioCurrency || "USD",
      tradeDate: new Date().toISOString().split('T')[0],
      fees: "0",
      feesCurrency: portfolioCurrency || "USD",
      notes: "",
    },
  });

  // Search for instruments
  const { data: searchResults } = useQuery({
    queryKey: ["instrument-search", searchQuery],
    queryFn: () => serverApi.searchInstruments(searchQuery),
    enabled: searchQuery.length > 2,
  });

  // Get instrument details when selected
  const { data: instrumentDetails } = useQuery({
    queryKey: ["instrument", selectedInstrument?.instrumentKey],
    queryFn: () => serverApi.getInstrument(selectedInstrument.instrumentKey),
    enabled: !!selectedInstrument?.instrumentKey,
  });

  useEffect(() => {
    if (selectedInstrument) {
      form.setValue("instrumentKey", selectedInstrument.instrumentKey);
      form.setValue("symbol", selectedInstrument.symbol);
      form.setValue("companyName", selectedInstrument.name);
      form.setValue("exchange", selectedInstrument.exchange);
    }
  }, [selectedInstrument, form]);

  useEffect(() => {
    if (instrumentDetails) {
      // Set the current price from instrument details
      form.setValue("price", instrumentDetails.cmp?.toString() || "");
    }
  }, [instrumentDetails, form]);

  const createTransactionMutation = useMutation({
    mutationFn: async (data: FormData) => {
      const tradeData = {
        portfolioId: data.portfolioId,
        instrumentKey: data.instrumentKey,
        symbol: data.symbol,
        exchange: data.exchange,
        quantity: data.quantity,
        price: data.price,
        currency: data.priceCurrency,
        tradeDate: new Date(data.tradeDate),
        fees: data.fees || "0",
        feesCurrency: data.feesCurrency || portfolioCurrency || "USD",
        instrumentType: "STK" as const,
        tradeType: tradeType,
        notes: data.notes,
      };

      await serverApi.createTrade(tradeData);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Trade added successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios", portfolioId] });
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios", portfolioId, "holdings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios", portfolioId, "transactions"] });
      onOpenChange(false);
      form.reset();
      setSelectedInstrument(null);
      setSearchQuery("");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add trade",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: FormData) => {
    if (!selectedInstrument) {
      toast({
        title: "Error",
        description: "Please select an instrument",
        variant: "destructive",
      });
      return;
    }
    createTransactionMutation.mutate(data);
  };

  const calculateTotal = () => {
    const quantity = parseFloat(form.watch("quantity") || "0");
    const price = parseFloat(form.watch("price") || "0");
    const fees = parseFloat(form.watch("fees") || "0");
    const total = (quantity * price) + fees;
    return total.toFixed(2);
  };

  const currencies = [
    "USD", "EUR", "GBP", "INR", "AUD", "CAD", "JPY", "CHF", "CNY", "SGD"
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">Add trade</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Search for instrument */}
            <div className="space-y-2">
              <FormLabel>Search by company name or code</FormLabel>
              <Input
                placeholder="Search for company..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full"
              />
              
              {/* Search results */}
              {searchResults && searchResults.length > 0 && !selectedInstrument && (
                <div className="border rounded-md p-2 space-y-2 max-h-48 overflow-y-auto">
                  {searchResults.map((result) => (
                    <Card
                      key={result.instrumentKey}
                      className="cursor-pointer hover:bg-accent"
                      onClick={() => setSelectedInstrument(result)}
                    >
                      <CardContent className="p-3">
                        <div className="flex justify-between items-start">
                          <div>
                            <div className="font-semibold">{result.symbol} | {result.exchange}</div>
                            <div className="text-sm text-muted-foreground">{result.name}</div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}

              {/* Selected instrument */}
              {selectedInstrument && (
                <Card className="bg-accent/50">
                  <CardContent className="p-3">
                    <div className="flex justify-between items-start">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                          <span className="text-sm font-semibold">{selectedInstrument.symbol.substring(0, 2)}</span>
                        </div>
                        <div>
                          <div className="font-semibold">{selectedInstrument.symbol} | {selectedInstrument.exchange}</div>
                          <div className="text-sm text-muted-foreground">{selectedInstrument.name}</div>
                        </div>
                      </div>
                      <Button 
                        type="button" 
                        variant="outline" 
                        size="sm"
                        onClick={() => setSelectedInstrument(null)}
                      >
                        Change
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Trade type */}
            <div className="space-y-2">
              <FormLabel>Trade type</FormLabel>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={tradeType === "BUY" ? "default" : "outline"}
                  onClick={() => setTradeType("BUY")}
                  className="flex-1"
                >
                  Buy
                </Button>
                <Button
                  type="button"
                  variant={tradeType === "SELL" ? "default" : "outline"}
                  onClick={() => setTradeType("SELL")}
                  className="flex-1"
                >
                  Sell
                </Button>
              </div>
            </div>

            {/* Trade date */}
            <FormField
              control={form.control}
              name="tradeDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Trade date</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input type="date" className="pl-10" {...field} />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Quantity */}
            <FormField
              control={form.control}
              name="quantity"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Quantity</FormLabel>
                  <FormControl>
                    <Input type="number" placeholder="e.g. 100" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Price with currency */}
            <div className="space-y-2">
              <FormLabel>Price</FormLabel>
              <div className="flex gap-2">
                <FormField
                  control={form.control}
                  name="price"
                  render={({ field }) => (
                    <FormItem className="flex-1">
                      <FormControl>
                        <Input type="number" step="0.01" placeholder="e.g. 150.00" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="priceCurrency"
                  render={({ field }) => (
                    <FormItem className="w-32">
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {currencies.map((currency) => (
                            <SelectItem key={currency} value={currency}>
                              {currency}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Exchange rate */}
            <div className="space-y-2">
              <FormLabel>Exchange rate</FormLabel>
              <div className="flex gap-2">
                <Input 
                  type="number" 
                  step="0.0001" 
                  placeholder="1.00" 
                  value={exchangeRate}
                  onChange={(e) => setExchangeRate(e.target.value)}
                  className="flex-1"
                />
                <div className="w-32 flex items-center justify-center bg-muted rounded-md px-3 py-2 text-sm">
                  {form.watch("priceCurrency")}/{portfolioCurrency}
                </div>
              </div>
              <FormDescription>
                {portfolioCurrency}1 = {form.watch("priceCurrency")}{exchangeRate}
              </FormDescription>
            </div>

            {/* Fees with currency */}
            <div className="space-y-2">
              <FormLabel>Fees (optional)</FormLabel>
              <div className="flex gap-2">
                <FormField
                  control={form.control}
                  name="fees"
                  render={({ field }) => (
                    <FormItem className="flex-1">
                      <FormControl>
                        <Input type="number" step="0.01" placeholder="0.00" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="feesCurrency"
                  render={({ field }) => (
                    <FormItem className="w-32">
                      <Select onValueChange={field.onChange} value={field.value || portfolioCurrency}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {currencies.map((currency) => (
                            <SelectItem key={currency} value={currency}>
                              {currency}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Notes */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes (optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Add any notes about this transaction..."
                      className="resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Total */}
            <div className="flex justify-between items-center py-4 border-t">
              <span className="font-semibold">Total</span>
              <div className="text-right">
                <div className="font-semibold text-lg">
                  {form.watch("feesCurrency") || portfolioCurrency} {calculateTotal()}
                </div>
                <div className="text-sm text-muted-foreground">
                  {form.watch("quantity")} shares @ {form.watch("price")} {form.watch("priceCurrency")}
                </div>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex gap-3 pt-4">
              <div className="flex-1" />
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createTransactionMutation.isPending}
              >
                {createTransactionMutation.isPending ? "Adding..." : "Add Transaction"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
