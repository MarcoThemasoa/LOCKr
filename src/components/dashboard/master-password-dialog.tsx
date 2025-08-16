'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/auth-provider';
import {
  generateKey,
  decrypt,
  base64ToArrayBuffer,
} from '@/lib/crypto';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';

const formSchema = z.object({
  masterPassword: z.string().min(1, 'Master password is required.'),
});

export function MasterPasswordDialog() {
  const { user, setMasterKey } = useAuth();
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(true);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      masterPassword: '',
    },
  });

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    if (!user) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'You are not logged in.',
      });
      return;
    }

    try {
      const userDocRef = doc(db, 'users', user.uid);
      const userDoc = await getDoc(userDocRef);

      if (!userDoc.exists()) {
        throw new Error('User data not found.');
      }

      const userData = userDoc.data();
      const salt = base64ToArrayBuffer(userData.salt);
      const iv = base64ToArrayBuffer(userData.iv);
      const verificationData = base64ToArrayBuffer(userData.verification);

      const key = await generateKey(values.masterPassword, new Uint8Array(salt));
      const decrypted = await decrypt(verificationData, key, new Uint8Array(iv));

      if (decrypted === 'LOCKrVerification') {
        setMasterKey(key);
        setIsOpen(false);
        toast({ title: 'Vault Unlocked' });
      } else {
        throw new Error('Incorrect master password.');
      }
    } catch (error) {
      console.error(error);
      toast({
        variant: 'destructive',
        title: 'Unlock Failed',
        description: 'Incorrect master password. Please try again.',
      });
      form.reset();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Unlock Your Vault</DialogTitle>
          <DialogDescription>
            Enter your master password to decrypt and access your saved
            credentials.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="masterPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Master Password</FormLabel>
                  <FormControl>
                    <Input type="password" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? 'Unlocking...' : 'Unlock'}
            </Button>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
