namespace DSP.Processors.Common
{
  partial class ModifySignalDlg
  {
    /// <summary>
    /// Required designer variable.
    /// </summary>
    private System.ComponentModel.IContainer components = null;

    /// <summary>
    /// Clean up any resources being used.
    /// </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing && (components != null))
      {
        components.Dispose();
      }
      base.Dispose(disposing);
    }

    #region Windows Form Designer generated code

    /// <summary>
    /// Required method for Designer support - do not modify
    /// the contents of this method with the code editor.
    /// </summary>
    private void InitializeComponent()
    {
      this.btCancel = new System.Windows.Forms.Button();
      this.btOK = new System.Windows.Forms.Button();
      this.numLength = new System.Windows.Forms.NumericUpDown();
      this.numFreq = new System.Windows.Forms.NumericUpDown();
      this.labelUpperFreq = new System.Windows.Forms.Label();
      this.labelLength = new System.Windows.Forms.Label();
      this.cbFreq = new System.Windows.Forms.ComboBox();
      this.cbLength = new System.Windows.Forms.ComboBox();
      ((System.ComponentModel.ISupportInitialize)(this.numLength)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numFreq)).BeginInit();
      this.SuspendLayout();
      // 
      // btCancel
      // 
      this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
      this.btCancel.Location = new System.Drawing.Point(67, 66);
      this.btCancel.Name = "btCancel";
      this.btCancel.Size = new System.Drawing.Size(80, 26);
      this.btCancel.TabIndex = 3;
      this.btCancel.Text = "Отмена";
      this.btCancel.UseVisualStyleBackColor = true;
      // 
      // btOK
      // 
      this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
      this.btOK.Location = new System.Drawing.Point(167, 66);
      this.btOK.Name = "btOK";
      this.btOK.Size = new System.Drawing.Size(80, 26);
      this.btOK.TabIndex = 2;
      this.btOK.Text = "OK";
      this.btOK.UseVisualStyleBackColor = true;
      // 
      // numLength
      // 
      this.numLength.Increment = new decimal(new int[] {
            100,
            0,
            0,
            0});
      this.numLength.Location = new System.Drawing.Point(146, 32);
      this.numLength.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numLength.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numLength.Name = "numLength";
      this.numLength.Size = new System.Drawing.Size(66, 20);
      this.numLength.TabIndex = 10;
      this.numLength.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
      // 
      // numFreq
      // 
      this.numFreq.Increment = new decimal(new int[] {
            500,
            0,
            0,
            0});
      this.numFreq.Location = new System.Drawing.Point(146, 7);
      this.numFreq.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numFreq.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numFreq.Name = "numFreq";
      this.numFreq.Size = new System.Drawing.Size(66, 20);
      this.numFreq.TabIndex = 7;
      this.numFreq.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
      // 
      // labelUpperFreq
      // 
      this.labelUpperFreq.AutoSize = true;
      this.labelUpperFreq.Location = new System.Drawing.Point(34, 9);
      this.labelUpperFreq.Name = "labelUpperFreq";
      this.labelUpperFreq.Size = new System.Drawing.Size(97, 13);
      this.labelUpperFreq.TabIndex = 6;
      this.labelUpperFreq.Text = "Макс. частота, Гц";
      // 
      // labelLength
      // 
      this.labelLength.AutoSize = true;
      this.labelLength.Location = new System.Drawing.Point(47, 34);
      this.labelLength.Name = "labelLength";
      this.labelLength.Size = new System.Drawing.Size(84, 13);
      this.labelLength.TabIndex = 9;
      this.labelLength.Text = "Длина спектра";
      // 
      // cbFreq
      // 
      this.cbFreq.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbFreq.DropDownWidth = 70;
      this.cbFreq.FormatString = "N0";
      this.cbFreq.FormattingEnabled = true;
      this.cbFreq.Location = new System.Drawing.Point(214, 6);
      this.cbFreq.Name = "cbFreq";
      this.cbFreq.Size = new System.Drawing.Size(17, 21);
      this.cbFreq.TabIndex = 8;
      // 
      // cbLength
      // 
      this.cbLength.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbLength.DropDownWidth = 70;
      this.cbLength.FormatString = "N0";
      this.cbLength.FormattingEnabled = true;
      this.cbLength.Location = new System.Drawing.Point(214, 31);
      this.cbLength.Name = "cbLength";
      this.cbLength.Size = new System.Drawing.Size(17, 21);
      this.cbLength.TabIndex = 11;
      // 
      // ModifySignalDlg
      // 
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.CancelButton = this.btCancel;
      this.ClientSize = new System.Drawing.Size(264, 104);
      this.Controls.Add(this.numLength);
      this.Controls.Add(this.numFreq);
      this.Controls.Add(this.labelUpperFreq);
      this.Controls.Add(this.labelLength);
      this.Controls.Add(this.cbFreq);
      this.Controls.Add(this.cbLength);
      this.Controls.Add(this.btCancel);
      this.Controls.Add(this.btOK);
      this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedToolWindow;
      this.KeyPreview = true;
      this.MaximizeBox = false;
      this.Name = "ModifySignalDlg";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
      this.Text = "Расчет спектра";
      this.Load += new System.EventHandler(this.OrdSpectrDlg_Load);
      ((System.ComponentModel.ISupportInitialize)(this.numLength)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numFreq)).EndInit();
      this.ResumeLayout(false);
      this.PerformLayout();

    }

    #endregion

    private System.Windows.Forms.Button btCancel;
    private System.Windows.Forms.Button btOK;
    private System.Windows.Forms.NumericUpDown numLength;
    private System.Windows.Forms.NumericUpDown numFreq;
    private System.Windows.Forms.Label labelUpperFreq;
    private System.Windows.Forms.Label labelLength;
    private System.Windows.Forms.ComboBox cbFreq;
    private System.Windows.Forms.ComboBox cbLength;

  }
}